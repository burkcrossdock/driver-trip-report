import { createSession, sessionCookie, verifyPin } from "@/lib/auth";
import {
  clearExpiredDriverLock,
  getDriverAuth,
  markPinFailure,
  resetPinFailures,
} from "@/lib/data";
import { csrfBlocked, handle, isUuid, json, readBody } from "@/lib/http";
import { asRecord, parsePin } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const blocked = csrfBlocked(request);
    if (blocked) return blocked;
    const body = asRecord(await readBody(request));
    const driverId = typeof body.driverId === "string" ? body.driverId : "";
    if (!isUuid(driverId)) return json({ error: "Pick your name." }, 400);
    const pin = parsePin(body.pin);
    await clearExpiredDriverLock(driverId);
    const driver = await getDriverAuth(driverId);
    if (!driver) return json({ error: "That driver is not on the list." }, 404);
    if (!driver.active) return json({ error: "This driver is turned off. Call the office." }, 403);
    if (driver.lockedUntil) {
      return json({ error: "Too many tries. Wait 15 minutes, then try again." }, 429);
    }
    if (!driver.pinHash) return json({ error: "Dan has not set a PIN for you yet." }, 400);
    const ok = await verifyPin(pin, driver.pinHash);
    if (!ok) {
      const locked = await markPinFailure(driverId);
      return json(
        { error: locked ? "Too many tries. Wait 15 minutes, then try again." : "Wrong PIN." },
        locked ? 429 : 401,
      );
    }
    await resetPinFailures(driverId);
    const token = await createSession("driver", driverId);
    return json({ ok: true, name: driver.name }, 200, {
      "set-cookie": sessionCookie(token, 60 * 24 * 60 * 60, request),
    });
  } catch (error) {
    return handle(error);
  }
}
