import { z } from "zod";

const input = z.object({
  resumeText: z.string().trim().min(1, "The resume has no readable text.").max(40000),
  jobDescription: z.string().trim().max(20000).default(""),
});
const stopWords = new Set("about after also and are before being can could every for from have into its may must our over some than that the their them then these they this those through under use using was were what when where which who will with would your".split(" "));
const checks = [
  ["contact_info", /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i, "Email address detected.", "Add a professional email address as plain text."],
  ["work_experience", /\b(experience|employment|internship|work history)\b/i, "Work experience is easy to locate.", "Add a Work Experience section with roles and dates."],
  ["education", /\b(education|degree|university|bachelor|master)\b/i, "Education is easy to locate.", "Add an Education section with your credentials."],
  ["skills", /\b(skills|technologies|competencies)\b/i, "A skills section was detected.", "Use a clear Skills heading and list relevant tools."],
  ["formatting", /\S[^\n]*\n\s*\S[^\n]*\n\s*\S/, "Text is separated into multiple lines.", "Use separate lines and clear section headings."],
];

function words(text) {
  return text.toLowerCase().match(/[a-z][a-z0-9+#.-]*/g)?.map((word) => word.replace(/\.+$/, "")) ?? [];
}

export function checkResume(body) {
  const { resumeText, jobDescription } = input.parse(body);
  const sections = {};
  const strengths = [];
  const improvements = [];
  for (const [section, pattern, strength, improvement] of checks) {
    const matched = pattern.test(resumeText);
    sections[section] = matched ? 100 : 0;
    (matched ? strengths : improvements).push(matched ? strength : improvement);
  }

  const resumeWords = new Set(words(resumeText));
  const counts = new Map();
  for (const word of words(jobDescription)) {
    if (word.length >= 3 && !stopWords.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const keywords = [...counts.keys()].sort((left, right) => counts.get(right) - counts.get(left)).slice(0, 20);
  const keywords_found = keywords.filter((word) => resumeWords.has(word));
  const keywords_missing = keywords.filter((word) => !resumeWords.has(word));
  const structure = Object.values(sections).reduce((sum, score) => sum + score, 0) / checks.length;
  const ats_score = keywords.length ? Math.round(structure * 0.7 + 30 * keywords_found.length / keywords.length) : structure;
  const grade = ats_score >= 90 ? "A" : ats_score >= 80 ? "B" : ats_score >= 70 ? "C" : ats_score >= 60 ? "D" : "F";
  const quick_wins = improvements.slice(0, 2);
  if (keywords_missing.length) quick_wins.push("Where accurate, use relevant terms from the job description to describe your experience.");
  quick_wins.push("Add measurable outcomes to your strongest accomplishments.");
  return {
    ats_score, grade, sections, strengths, improvements, quick_wins: quick_wins.slice(0, 3),
    keywords_found, keywords_missing,
    summary: `This local estimate uses the sections detectable in your resume text.${keywords.length ? ` It found ${keywords_found.length} of ${keywords.length} selected terms from the job description.` : ""}`,
  };
}

const genericTerms = new Set("job jobs hiring company team work working experience years skills skill required requirements looking seeking candidate candidates role position full time part office good strong knowledge ability excellent responsible responsibilities join development professional projects related qualification qualifications".split(" "));

function matchTerms(text) {
  return new Set(words(text).filter(term =>
    term.length >= 2 && !stopWords.has(term) && !genericTerms.has(term)
  ));
}

export function matchInput(body) {
  return input.extend({ jobDescription: z.string().trim().min(2).max(302),
    role: z.string().trim().max(100).optional(),
    location: z.string().trim().max(100).optional(),
  }).parse(body);
}

export function matchJobs({ resumeText, jobDescription, role, location }, jobs) {
  const resume = matchTerms(resumeText);
  const preferences = matchTerms(jobDescription);
  if (!preferences.size) return [];

  const roleWords = matchTerms(role ?? "");
  const place = location?.toLowerCase().replace("bangalore", "bengaluru");
  const matches = [];
  for (const job of jobs) {
    const title = matchTerms(job.title);
    if (roleWords.size && ![...roleWords].some(word => title.has(word))) continue;
    const city = job.location?.toLowerCase().replace("bangalore", "bengaluru") ?? "";
    if (place && place !== "anywhere" && !city.includes(place) &&
        !(place === "remote" && /remote/i.test(job.description))) continue;
    const details = matchTerms([city, job.company.name, job.description, job.requirements].join(" "));
    const terms = new Set([...title, ...details]);
    const requested = [...preferences].filter(term => terms.has(term));
    const skills = [...terms].filter(term => resume.has(term));
    if (!requested.length) continue;

    const score = requested.length * 3 + requested.filter(term => title.has(term)).length * 4
      + skills.length + skills.filter(term => title.has(term)).length * 2;
    matches.push({
      source: job.source ?? "SmartHire", title: job.title, company: job.company, location: job.location,
      description: job.description.slice(0, 240),
      keywords: [...new Set([...requested, ...skills])].slice(0, 8),
      applyUrl: job.applyUrl ?? `/job/${job.id}?apply=1`, score,
    });
  }
  return matches.sort((a, b) => b.score - a.score);
}
