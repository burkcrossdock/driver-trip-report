export async function sendJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (response.status === 401) {
    window.location.href = "/";
    throw new Error("Sign in again.");
  }
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Try again.");
  }
  return data as T;
}
