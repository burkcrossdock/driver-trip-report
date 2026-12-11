import { requireDriver } from "@/lib/auth";
import { getTrip, reorderStops } from "@/lib/data";
import { recordAudit } from "@/lib/office";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { driverView } from "@/lib/driver-view";
import { driverCanAccess } from "@/lib/team";
import { asRecord } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireDriver(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    const trip = await getTrip(id);
    if (!trip || !driverCanAccess(trip, session.driverId)) throw new HttpError(404, "Trip not found.");
    if (trip.status !== "open") throw new HttpError(400, "This trip is closed.");
    const body = asRecord(await readBody(request));
    if (!Array.isArray(body.orderedIds) || body.orderedIds.some((item) => typeof item !== "string" || !isUuid(item))) {
      throw new HttpError(400, "The stop list changed. Reload and try again.");
    }
    await reorderStops(id, session.driverId, body.orderedIds);
    await recordAudit(id, { role: "driver", label: session.driverName }, "Reordered the stops.");
    const updated = await getTrip(id);
    return json({ trip: updated ? driverView(updated) : null });
  } catch (error) {
    return handle(error);
  }
}
