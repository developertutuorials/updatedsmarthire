import { api } from "./client";

export function applyToJob(_, { job_id, experience, skills, education, resume }) {
  const body = new FormData();
  body.append("experience", experience);
  body.append("skills", skills);
  body.append("education", education);
  body.append("resume", resume);
  return api(`/jobs/${job_id}/applications`, { method: "POST", body });
}

export function updateApplicationStatus({ applicationId }, status) {
  return api(`/applications/${applicationId}`, { method: "PATCH", body: { status } });
}

export const getApplications = () => api("/me/applications");
