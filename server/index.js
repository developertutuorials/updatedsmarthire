import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";
import { z, ZodError } from "zod";
import { one, all, execute, initialize } from "./db.js";
import { auth, loadUser, requireRole, requireUser } from "./auth.js";
import { externalJobs } from "./job-sources.js";
import { checkResume, matchInput, matchJobs } from "./resume.js";

if (!process.env.VERCEL) await initialize();
const app = express();
if (process.env.RENDER || process.env.VERCEL) app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use("/api", (req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  const origin = req.get("origin");
  const expectedOrigin = process.env.APP_ORIGIN ?? process.env.RENDER_EXTERNAL_URL ?? `${req.protocol}://${req.get("host")}`;
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && origin && origin !== expectedOrigin) {
    return res.status(403).json({ error: "Request origin is not allowed." });
  }
  next();
});
app.use("/api", express.json({ limit: "128kb" }), loadUser);
app.get("/api/health", (_, res) => res.json({ status: "ok", jobMatches: true }));
app.use("/api/auth", auth);
app.post("/api/resume-check", async (req, res) => res.json(checkResume(req.body)));
app.get("/api/companies/:id/logo", async (req, res) => {
  const company = await one("SELECT logo, logo_type FROM companies WHERE id = $1", id.parse(req.params.id));
  if (!company) return res.status(404).json({ error: "Logo not found." });
  res.type(company.logo_type).send(company.logo);
});
app.use("/api", requireUser);

const id = z.coerce.number().int().positive().safe();
const requiredText = (max) => z.string().trim().min(1).max(max);
const upload = (field, fileSize) => multer({ limits: { fileSize, files: 1, fields: 8, fieldSize: 4096 } }).single(field);

const companyDetails = (company) => ({ ...company, logo_url: `/api/companies/${company.id}/logo` });
const jobSelect = "SELECT jobs.*, companies.name AS company_name FROM jobs JOIN companies ON companies.id = jobs.company_id";
const jobDetails = ({ company_name, ...job }) => ({
  ...job,
  isopen: Boolean(job.isopen),
  company: companyDetails({ id: job.company_id, name: company_name }),
});
const applicationFields = "applications.id, job_id, applicant_id, applications.name, experience, skills, education, applications.status, applications.created_at";
const applicationDetails = (application) => ({ ...application, resume: `/api/applications/${application.id}/resume` });

async function findJob(jobId) {
  const job = await one(`${jobSelect} WHERE jobs.id = $1`, id.parse(jobId));
  if (!job) throw Object.assign(new Error("Job not found."), { status: 404 });
  return job;
}

async function ownedJob(req) {
  const job = await findJob(req.params.id);
  if (job.recruiter_id !== req.user.id) {
    throw Object.assign(new Error("You can only manage your own jobs."), { status: 403 });
  }
  return job;
}

function fileType(buffer) {
  if (!buffer) return "";
  if (buffer.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (buffer.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "image/jpeg";
  if (buffer.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (buffer.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"))) return "application/msword";
  if (buffer.subarray(0, 4).equals(Buffer.from("504b0304", "hex"))) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "";
}

app.get("/api/companies", async (_, res) => res.json((await all("SELECT id, name FROM companies ORDER BY name")).map(companyDetails)));
app.post("/api/companies", requireRole("recruiter"), upload("logo", 2 * 1024 * 1024), async (req, res) => {
  const name = requiredText(120).parse(req.body?.name);
  const type = fileType(req.file?.buffer);
  if (!["image/png", "image/jpeg"].includes(type)) return res.status(400).json({ error: "Upload a PNG or JPEG logo." });
  const result = await execute("INSERT INTO companies (name, logo, logo_type) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id", name, req.file.buffer, type);
  if (!result.changes) return res.status(409).json({ error: "That company already exists." });
  res.status(201).json([companyDetails({ id: result.id, name })]);
});

app.post("/api/job-matches", requireRole("candidate"), async (req, res) => {
  const input = matchInput(req.body);
  const external = await externalJobs(input.jobDescription);
  const jobs = await all(`${jobSelect}
    WHERE jobs.isopen = 1 AND NOT EXISTS (
      SELECT 1 FROM applications WHERE job_id = jobs.id AND applicant_id = $1
    ) ORDER BY jobs.id DESC`, req.user.id);
  const matches = matchJobs(input, [...jobs.map(jobDetails), ...external.jobs]);
  res.json({ matches, unavailable: external.unavailable });
});

app.get("/api/jobs", async (req, res) => {
  const { location, company_id, searchQuery } = z.object({
    location: requiredText(120).optional(), company_id: id.optional(), searchQuery: z.string().trim().max(200).optional(),
  }).parse(req.query);
  const rows = await all(`
    SELECT jobs.*, companies.name AS company_name, saved_jobs.id AS saved_id
    FROM jobs JOIN companies ON companies.id = jobs.company_id
    LEFT JOIN saved_jobs ON saved_jobs.job_id = jobs.id AND saved_jobs.user_id = $1
    WHERE ($2::text IS NULL OR location = $3) AND ($4::int IS NULL OR jobs.company_id = $5)
      AND strpos(lower(title), lower($6)) > 0
    ORDER BY jobs.id DESC
  `, req.user.id, location ?? null, location ?? null, company_id ?? null, company_id ?? null, searchQuery || "");
  res.json(rows.map(({ saved_id, ...job }) => ({ ...jobDetails(job), saved: saved_id ? [{ id: saved_id }] : [] })));
});

app.get("/api/me/jobs", async (req, res) => {
  res.json((await all(`${jobSelect} WHERE recruiter_id = $1 ORDER BY jobs.id DESC`, req.user.id)).map(jobDetails));
});

app.get("/api/me/saved-jobs", async (req, res) => {
  const jobs = await all(`${jobSelect} JOIN saved_jobs ON saved_jobs.job_id = jobs.id
    WHERE saved_jobs.user_id = $1 ORDER BY saved_jobs.id DESC`, req.user.id);
  res.json(jobs.map((job) => ({ id: job.id, job: jobDetails(job) })));
});

app.get("/api/jobs/:id", async (req, res) => {
  const job = await findJob(req.params.id);
  const owner = job.recruiter_id === req.user.id;
  const applications = owner ? (await all(`SELECT ${applicationFields} FROM applications WHERE job_id = $1 ORDER BY id DESC`, job.id)).map(applicationDetails) : [];
  const applicantCount = (await one("SELECT count(*)::int AS total FROM applications WHERE job_id = $1", job.id)).total;
  const applied = Boolean(await one("SELECT id FROM applications WHERE job_id = $1 AND applicant_id = $2", job.id, req.user.id));
  res.json({ ...jobDetails(job), applications, applicantCount, applied });
});

app.post("/api/jobs", requireRole("recruiter"), async (req, res) => {
  const job = z.object({
    title: requiredText(200), description: requiredText(20000), location: requiredText(120),
    requirements: requiredText(20000), company_id: id,
  }).parse(req.body);
  if (!await one("SELECT id FROM companies WHERE id = $1", job.company_id)) {
    return res.status(400).json({ error: "Select an existing company." });
  }
  const result = await execute(`INSERT INTO jobs (recruiter_id, company_id, title, description, location, requirements, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, req.user.id, job.company_id, job.title, job.description, job.location,
    job.requirements, new Date().toISOString());
  res.status(201).json([jobDetails(await findJob(result.id))]);
});

app.patch("/api/jobs/:id", requireRole("recruiter"), async (req, res) => {
  const job = await ownedJob(req);
  const isopen = z.boolean().parse(req.body?.isopen);
  await execute("UPDATE jobs SET isopen = $1 WHERE id = $2", Number(isopen), job.id);
  res.json([jobDetails({ ...job, isopen })]);
});

app.delete("/api/jobs/:id", requireRole("recruiter"), async (req, res) => {
  const job = await ownedJob(req);
  await execute("DELETE FROM jobs WHERE id = $1", job.id);
  res.json([jobDetails(job)]);
});

app.put("/api/jobs/:id/saved", async (req, res) => {
  const job = await findJob(req.params.id);
  const saved = z.boolean().parse(req.body?.saved);
  if (!saved) {
    await execute("DELETE FROM saved_jobs WHERE user_id = $1 AND job_id = $2", req.user.id, job.id);
    return res.json([]);
  }
  await execute("INSERT INTO saved_jobs (user_id, job_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id", req.user.id, job.id);
  res.json([await one("SELECT id FROM saved_jobs WHERE user_id = $1 AND job_id = $2", req.user.id, job.id)]);
});

app.post("/api/jobs/:id/applications", requireRole("candidate"), upload("resume", (process.env.VERCEL ? 4 : 5) * 1024 * 1024), async (req, res) => {
  const job = await findJob(req.params.id);
  if (!job.isopen) return res.status(409).json({ error: "This job is closed." });
  const fields = z.object({
    experience: z.coerce.number().int().min(0).max(100),
    skills: requiredText(4096),
    education: z.enum(["Intermediate", "Graduate", "Post Graduate"]),
  }).parse(req.body);
  const type = fileType(req.file?.buffer);
  const extensions = {
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  };
  if (!extensions[type] || !req.file.originalname.toLowerCase().endsWith(extensions[type])) {
    return res.status(400).json({ error: "Upload a PDF, DOC, or DOCX resume." });
  }
  const result = await execute(`INSERT INTO applications
    (job_id, applicant_id, name, experience, skills, education, created_at, resume, resume_type, resume_name)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT DO NOTHING RETURNING id`, job.id, req.user.id, req.user.fullName, fields.experience, fields.skills,
    fields.education, new Date().toISOString(), req.file.buffer, type, `resume${extensions[type]}`);
  if (!result.changes) return res.status(409).json({ error: "You already applied for this job." });
  res.status(201).json([applicationDetails(await one(`SELECT ${applicationFields} FROM applications WHERE id = $1`, result.id))]);
});

app.get("/api/me/applications", async (req, res) => {
  const rows = await all(`SELECT ${applicationFields}, jobs.title, companies.name AS company_name
    FROM applications JOIN jobs ON jobs.id = job_id JOIN companies ON companies.id = jobs.company_id
    WHERE applicant_id = $1 ORDER BY applications.id DESC`, req.user.id);
  res.json(rows.map(({ title, company_name, ...application }) => ({
    ...applicationDetails(application), job: { title, company: { name: company_name } },
  })));
});

app.patch("/api/applications/:id", requireRole("recruiter"), async (req, res) => {
  const applicationId = id.parse(req.params.id);
  const status = z.enum(["applied", "interviewing", "hired", "rejected"]).parse(req.body?.status);
  const updated = await execute(`UPDATE applications SET status = $1 WHERE id = $2
    AND job_id IN (SELECT id FROM jobs WHERE recruiter_id = $3)`, status, applicationId, req.user.id);
  if (!updated.changes) return res.status(404).json({ error: "Application not found." });
  res.json({ status });
});

app.get("/api/applications/:id/resume", async (req, res) => {
  const application = await one(`SELECT resume, resume_type, resume_name FROM applications
    JOIN jobs ON jobs.id = job_id WHERE applications.id = $1 AND (applicant_id = $2 OR recruiter_id = $3)`, id.parse(req.params.id), req.user.id, req.user.id);
  if (!application) return res.status(404).json({ error: "Resume not found." });
  res.attachment(application.resume_name).type(application.resume_type).send(application.resume);
});

app.use("/api", (_, res) => res.status(404).json({ error: "Endpoint not found." }));

if (process.env.SMARTHIRE_SERVE_FRONTEND === "true") {
  const frontend = new URL("../dist/", import.meta.url);
  app.use("/assets", express.static(fileURLToPath(new URL("assets/", frontend)), {
    immutable: true,
    maxAge: "1y",
    fallthrough: false,
  }));
  app.use(express.static(fileURLToPath(frontend), { index: false }));
  app.get("/{*path}", (req, res, next) => {
    if (!req.get("accept")?.includes("text/html") && req.path !== "/") return next();
    res.sendFile(fileURLToPath(new URL("index.html", frontend)), { cacheControl: false });
  });
}
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return res.status(400).json({ error: [issue.path.join("."), issue.message].filter(Boolean).join(" — ") });
  }
  if (error instanceof multer.MulterError) {
    return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: error.message });
  }
  if (error.status && error.status < 500) return res.status(error.status).json({ error: error.message });
  console.error(error);
  res.status(500).json({ error: "Something went wrong on the server." });
});

const port = Number(process.env.PORT ?? 3001);
const host = process.env.SMARTHIRE_HOST ?? "127.0.0.1";
if (!process.env.VERCEL) {
  app.listen(port, host, () => console.log(`SmartHire API listening at http://${host}:${port}`));
}

export default app;
