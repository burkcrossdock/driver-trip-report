import { requireDriver } from "@/lib/auth";
import { listDriverOptions } from "@/lib/data";
import { handle, json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await requireDriver(request);
    if (session instanceof Response) return session;
    const drivers = (await listDriverOptions()).filter((driver) => driver.id !== session.driverId);
    return json({ drivers });
  } catch (error) {
    return handle(error);
  }
}
