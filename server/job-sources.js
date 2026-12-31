const cache = new Map();

async function fetchJson(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error("Job feed unavailable");
  return response.json();
}

function externalJob(source, name, title, location, applyUrl, description = "") {
  if (!title || !applyUrl?.startsWith("https://")) return null;
  return { source, company: { name }, title, location, applyUrl, description, requirements: "" };
}

async function greenhouse(name) {
  const board = name.toLowerCase();
  const data = await fetchJson(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
  return data.jobs.map(job => externalJob(name, name, job.title, job.location.name,
    job.absolute_url, job.content.replace(/&lt;[^]*?&gt;|<[^>]*>|&\w+;/g, " ").replace(/\s+/g, " ")));
}

async function workday() {
  const host = "https://workday.wd5.myworkdayjobs.com";
  const getPage = offset => fetchJson(`${host}/wday/cxs/workday/Workday/jobs`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ limit: 20, offset, searchText: "", appliedFacets: {} }),
  });
  const first = await getPage(0);
  const jobs = first.jobPostings;
  let incomplete = false;
  for (let offset = 20; offset < first.total; offset += 100) {
    const requests = [];
    for (let page = offset; page < Math.min(offset + 100, first.total); page += 20) {
      requests.push(getPage(page));
    }
    for (const result of await Promise.allSettled(requests)) {
      if (result.status === "fulfilled") jobs.push(...result.value.jobPostings);
      else incomplete = true;
    }
  }
  return { incomplete, jobs: jobs.map(job => externalJob("Workday", "Workday", job.title, job.locationsText,
    `${host}/en-US/Workday${job.externalPath}`, job.remoteType)) };
}

async function googleJobs(query) {
  const params = new URLSearchParams({
    engine: "google_jobs", q: query, gl: "in", hl: "en", api_key: process.env.SERPAPI_API_KEY,
  });
  const data = await fetchJson(`https://serpapi.com/search.json?${params}`);
  if (data.error) throw new Error("Search unavailable");
  return (data.jobs_results ?? []).flatMap(job => (job.apply_options ?? []).map(option =>
    externalJob(option.title, job.company_name, job.title, job.location, option.link, job.description)));
}

function cached(name, load) {
  const entry = cache.get(name);
  if (entry && entry.expires > Date.now()) return entry.promise;
  const promise = load().catch(error => {
    cache.delete(name);
    throw error;
  });
  cache.set(name, { promise, expires: Date.now() + 10 * 60 * 1000 });
  return promise;
}

export async function externalJobs(query) {
  const sources = ["Stripe", "Databricks", "Reddit"].map(name => [name, () => greenhouse(name)]);
  sources.push(["Workday", workday]);
  if (process.env.SERPAPI_API_KEY) sources.push(["Google Jobs", () => googleJobs(query)]);
  const results = await Promise.allSettled(sources.map(([name, load]) =>
    name === "Google Jobs" ? load() : cached(name, load)));
  const unavailable = [];
  const jobs = results.flatMap((result, index) => {
    if (result.status === "fulfilled") {
      if (result.value.incomplete) unavailable.push("Some Workday listings");
      return result.value.jobs ?? result.value;
    }
    unavailable.push(sources[index][0]);
    return [];
  });
  const unique = new Map(jobs.filter(Boolean).map(job => [job.applyUrl, job]));
  return { jobs: [...unique.values()], unavailable };
}
