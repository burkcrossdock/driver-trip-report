import { hashPin, requireAdmin } from "@/lib/auth";
import { clearPhoneLoginLock, getDriverAuth, listDrivers, updateDriver } from "@/lib/data";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { asRecord, parseOptionalPhone, parsePersonName, parsePin, parseRate } from "@/lib/validate";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "That driver is not on the list.");
    const body = asRecord(await readBody(request));
    const name = parsePersonName(body.name);
    const payRate = parseRate(body.payRate);
    const active = body.active === true || body.active === "true";
    const pinHash = body.pin == null || body.pin === "" ? undefined : await hashPin(parsePin(body.pin));
    const phone = parseOptionalPhone(body.phone);
    const existing = body.unlock === true ? await getDriverAuth(id) : null;
    await updateDriver(id, { name, payRate, active, pinHash, phone, unlock: body.unlock === true });
    if (body.unlock === true) {
      if (existing?.phone) await clearPhoneLoginLock(existing.phone);
      if (phone) await clearPhoneLoginLock(phone);
    }
    return json({ drivers: await listDrivers() });
  } catch (error) {
    return handle(error);
  }
}
