export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200, extra?: Record<string, string>): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store", ...extra },
  });
}

export function logSafe(error: unknown) {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[database]"));
}

export function handle(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  logSafe(error);
  return json({ error: "Something went wrong. Try again." }, 500);
}

export async function readBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 7_000_000) throw new HttpError(413, "That upload is too large.");
  if (!text) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, "That request was not valid.");
  }
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

/** State-changing cookie routes: same-origin fetches only. */
export function csrfBlocked(request: Request): Response | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return json({ error: "Blocked." }, 403);
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return json({ error: "Blocked." }, 403);
  return null;
}
