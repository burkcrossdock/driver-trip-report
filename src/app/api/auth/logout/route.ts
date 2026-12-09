import { clearSessionCookie, deleteSession, sessionFromRequest } from "@/lib/auth";
import { csrfBlocked, handle, json } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const blocked = csrfBlocked(request);
    if (blocked) return blocked;
    const session = await sessionFromRequest(request);
    if (session) await deleteSession(session.sessionId);
    return json({ ok: true }, 200, { "set-cookie": clearSessionCookie(request) });
  } catch (error) {
    return handle(error);
  }
}
