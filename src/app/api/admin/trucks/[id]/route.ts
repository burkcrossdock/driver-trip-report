import { requireAdmin } from "@/lib/auth";
import { listTrucks, updateTruck } from "@/lib/data";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { asRecord, parseTruckNumber } from "@/lib/validate";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "That truck is not on the list.");
    const body = asRecord(await readBody(request));
    await updateTruck(id, {
      number: parseTruckNumber(body.number),
      active: body.active === true || body.active === "true",
    });
    return json({ trucks: await listTrucks(false) });
  } catch (error) {
    return handle(error);
  }
}
