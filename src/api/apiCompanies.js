import { api } from "./client";

export const getCompanies = () => api("/companies");

export function addNewCompany(_, { name, logo }) {
  const body = new FormData();
  body.append("name", name);
  body.append("logo", logo);
  return api("/companies", { method: "POST", body });
}
