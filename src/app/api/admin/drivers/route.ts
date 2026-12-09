import { requireAdmin } from "@/lib/auth";
import { hashPin } from "@/lib/auth";
import { createDriver, listDrivers } from "@/lib/data";
import { DEFAULT_PAY_RATE } from "@/lib/constants";
import { handle, json, readBody } from "@/lib/http";
import { asRecord, parseOptionalPhone, parsePersonName, parsePin, parseRate } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    return json({ drivers: await listDrivers() });
  } catch (error) {
    return handle(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const body = asRecord(await readBody(request));
    const name = parsePersonName(body.name);
    const payRate = body.payRate == null || body.payRate === "" ? DEFAULT_PAY_RATE : parseRate(body.payRate);
    const pinHash = body.pin == null || body.pin === "" ? null : await hashPin(parsePin(body.pin));
    await createDriver({ name, payRate, pinHash, phone: parseOptionalPhone(body.phone) });
    return json({ drivers: await listDrivers() });
  } catch (error) {
    return handle(error);
  }
}
