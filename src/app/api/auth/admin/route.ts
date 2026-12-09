import {
  adminPasswordConfigured,
  createSession,
  secretsMatch,
  sessionCookie,
} from "@/lib/auth";
import { clearExpiredAdminLock, getAdminLock, markAdminFailure, resetAdminFailures } from "@/lib/data";
import { csrfBlocked, handle, json, readBody } from "@/lib/http";
import { asRecord } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const blocked = csrfBlocked(request);
    if (blocked) return blocked;
    if (!adminPasswordConfigured()) {
      return json({ error: "Office sign-in is not set up yet." }, 503);
    }
    await clearExpiredAdminLock();
    const lockedUntil = await getAdminLock();
    if (lockedUntil) return json({ error: "Too many tries. Wait 15 minutes, then try again." }, 429);
    const body = asRecord(await readBody(request));
    const password = typeof body.password === "string" ? body.password : "";
    const expected = process.env.ADMIN_PASSWORD ?? "";
    if (password.length === 0 || password.length > 200 || !secretsMatch(expected, password)) {
      const locked = await markAdminFailure();
      return json(
        { error: locked ? "Too many tries. Wait 15 minutes, then try again." : "Wrong password." },
        locked ? 429 : 401,
      );
    }
    await resetAdminFailures();
    const token = await createSession("admin", null);
    return json({ ok: true }, 200, {
      "set-cookie": sessionCookie(token, 14 * 24 * 60 * 60, request),
    });
  } catch (error) {
    return handle(error);
  }
}
