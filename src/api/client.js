export async function api(path, { method = "GET", body } = {}) {
  const form = body instanceof FormData;
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body !== undefined && !form ? { "Content-Type": "application/json" } : undefined,
    body: body === undefined || form ? body : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || "The server could not complete the request.");
  return data;
}
