import { api } from "./client";

export function getJobs({ location, company_id, searchQuery }) {
  const query = new URLSearchParams();
  if (location) query.set("location", location);
  if (company_id) query.set("company_id", company_id);
  if (searchQuery) query.set("searchQuery", searchQuery);
  return api(`/jobs?${query}`);
}

export const getSavedJobs = () => api("/me/saved-jobs");
export const getSingleJob = ({ job_id }) => api(`/jobs/${job_id}`);
export const getMyJobs = () => api("/me/jobs");

export function saveJob(_, { job_id, saved }) {
  return api(`/jobs/${job_id}/saved`, { method: "PUT", body: { saved } });
}

export function updateHiringStatus({ job_id }, isopen) {
  return api(`/jobs/${job_id}`, { method: "PATCH", body: { isopen } });
}

export function deleteJob({ job_id }) {
  return api(`/jobs/${job_id}`, { method: "DELETE" });
}

export function addNewJob(_, job) {
  return api("/jobs", { method: "POST", body: job });
}
