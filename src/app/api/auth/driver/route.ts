import { createSession, hashPin, sessionCookie, verifyPin } from "@/lib/auth";
import {
  clearLoginFailures,
  listDriversForLogin,
  loginLocked,
  recordLoginFailure,
  resetPinFailures,
} from "@/lib/data";
import { csrfBlocked, handle, json, readBody } from "@/lib/http";
import { normalizePhone } from "@/lib/phone";
import { asRecord } from "@/lib/validate";

export const runtime = "nodejs";

const GENERIC = "Check your phone number and PIN.";
const LOCKED = "Check your phone number and PIN. Try again in a few minutes.";

function clientAddress(request: Request): string {
  const first = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? "";
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(first)) return first.slice(0, 64);
  if (/^[0-9a-f:]+$/i.test(first) && first.includes(":")) return first.slice(0, 64);
  return "unknown";
}

async function dummyPinHash(): Promise<string> {
  const cache = globalThis as unknown as { dummyPinHash?: string };
  cache.dummyPinHash ??= await hashPin("0000");
  return cache.dummyPinHash;
}

export async function POST(request: Request) {
  try {
    const blocked = csrfBlocked(request);
    if (blocked) return blocked;
    const body = asRecord(await readBody(request));
    const rawPhone = typeof body.phone === "string" ? body.phone.slice(0, 40) : "";
    const pin = typeof body.pin === "string" && /^\d{4}$/.test(body.pin) ? body.pin : "";
    const phone = normalizePhone(rawPhone);
    const ip = clientAddress(request);
    const phoneLocked = phone ? await loginLocked("phone", phone) : false;
    const ipLocked = await loginLocked("ip", ip);

    const drivers = await listDriversForLogin();
    const matches = phone
      ? drivers.filter((driver) => driver.active && driver.phone === phone && driver.pinHash)
      : [];
    const matched = matches.length === 1 ? matches[0] : null;
    const hash = matched?.pinHash ?? (await dummyPinHash());
    const pinOk = pin ? await verifyPin(pin, hash) : false;
    const accepted = Boolean(matched && pinOk && !phoneLocked && !ipLocked);

    if (accepted && matched && phone) {
      await clearLoginFailures("phone", phone);
      await clearLoginFailures("ip", ip);
      await resetPinFailures(matched.id);
      const token = await createSession("driver", matched.id);
      return json({ ok: true }, 200, {
        "set-cookie": sessionCookie(token, 60 * 24 * 60 * 60, request),
      });
    }

    if (phoneLocked || ipLocked) return json({ error: LOCKED }, 429);
    const phoneHit = phone ? await recordLoginFailure("phone", phone) : false;
    const ipHit = await recordLoginFailure("ip", ip);
    return json({ error: phoneHit || ipHit ? LOCKED : GENERIC }, phoneHit || ipHit ? 429 : 401);
  } catch (error) {
    return handle(error);
  }
}
