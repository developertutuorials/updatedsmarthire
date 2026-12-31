# SmartHire

SmartHire is a React job portal with a local Express API and PostgreSQL database. Recruiters can create companies and jobs, manage hiring status, and review applications. Candidates can browse and save jobs, apply with a resume, and track their application status.

## Setup

Use Node 22 and npm ci. Set DATABASE_URL in the ignored root .env file to the PostgreSQL connection string. The server initializes tables on startup. For Neon use the pooled connection string with TLS.

Run npm run server and npm run dev in separate terminals. Open http://localhost:5173. For Docker use docker compose up --build -d and open http://127.0.0.1:8081. Both use the configured PostgreSQL database.

## Deployment

Use the Vercel CLI with an existing project configured with DATABASE_URL. The Jenkinsfile runs tests and builds before deploying main. Set Jenkins secret text credentials smarthire-vercel-org, smarthire-vercel-project and smarthire-vercel-token. Keep automatic Git deployments disabled.

## Optional legacy import

Before allowing public signups, run npm run import:sqlite against an empty destination to copy the old server/data/smarthire.sqlite database. You can pass a different SQLite snapshot path after --. This imports accounts, jobs, companies, bookmarks and applications including files. Sessions are excluded. The source is read-only.

A job application accepts PDF, DOC, or DOCX resumes up to 4 MB. Resume downloads are available to the applicant and the recruiter who owns the job. The separate Resume Checker accepts TXT and text-based PDF files and returns a local estimate based on detected sections and job-description keywords.

## Build the frontend

```sh
npm run build
```

## Job Match Agent

Sign in as a candidate, open Job Match Agent, and supply a PDF with selectable text or a TXT resume and a short role query. The server ranks open SmartHire jobs and public listings from Stripe, Databricks, Reddit and Workday. Company feeds refresh every ten minutes. The agent processes resume text locally without storing it. External links open the original listing for application.

LinkedIn and Naukri links open a search on those sites. For additional Google Jobs results and application links, set the optional server environment variable `SERPAPI_API_KEY` in the ignored root `.env` for Docker Compose, or export it before running the API. This sends the role query to SerpApi and may use paid search credits.
