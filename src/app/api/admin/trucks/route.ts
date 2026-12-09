import { requireAdmin } from "@/lib/auth";
import { createTruck, listTrucks } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { asRecord, parseTruckNumber } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    return json({ trucks: await listTrucks(false) });
  } catch (error) {
    return handle(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const body = asRecord(await readBody(request));
    await createTruck(parseTruckNumber(body.number));
    return json({ trucks: await listTrucks(false) });
  } catch (error) {
    return handle(error);
  }
}
