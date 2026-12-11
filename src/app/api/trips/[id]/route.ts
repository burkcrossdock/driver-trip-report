import { requireDriver } from "@/lib/auth";
import { getTrip } from "@/lib/data";
import { handle, HttpError, isUuid, json } from "@/lib/http";
import { driverView } from "@/lib/driver-view";
import { driverCanAccess } from "@/lib/team";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireDriver(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    const trip = await getTrip(id);
    if (!trip || !driverCanAccess(trip, session.driverId)) throw new HttpError(404, "Trip not found.");
    return json({ trip: driverView(trip) });
  } catch (error) {
    return handle(error);
  }
}
