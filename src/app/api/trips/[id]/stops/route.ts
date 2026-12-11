import { requireDriver } from "@/lib/auth";
import { addStops, getTrip } from "@/lib/data";
import { recordAudit } from "@/lib/office";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { driverView } from "@/lib/driver-view";
import { driverCanAccess } from "@/lib/team";
import { asRecord, driverStopFields, parseCity, parseLocalDateTime, parseState, parseStopType } from "@/lib/validate";

export const runtime = "nodejs";

async function ownOpenTrip(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireDriver(request);
  if (session instanceof Response) return session;
  const { id } = await context.params;
  if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
  const trip = await getTrip(id);
  if (!trip || !driverCanAccess(trip, session.driverId)) throw new HttpError(404, "Trip not found.");
  if (trip.status !== "open") throw new HttpError(400, "This trip is closed.");
  return { session, trip };
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owned = await ownOpenTrip(request, context);
    if (owned instanceof Response) return owned;
    const body = asRecord(await readBody(request));
    if (!Array.isArray(body.stops) || body.stops.length === 0 || body.stops.length > 15) {
      throw new HttpError(400, "Add at least one stop.");
    }
    const stops = body.stops.map((item) => {
      const stop = asRecord(item);
      return driverStopFields({
        city: parseCity(stop.city),
        state: parseState(stop.state),
        stopType: parseStopType(stop.stopType),
        occurredLocal: parseLocalDateTime(stop.occurredLocal),
        payOverride: stop.payOverride,
      });
    });
    await addStops(owned.trip.id, owned.session.driverId, stops);
    await recordAudit(owned.trip.id, { role: "driver", label: owned.session.driverName }, `Added ${stops.length} stop${stops.length === 1 ? "" : "s"}.`);
    const trip = await getTrip(owned.trip.id);
    return json({ trip: trip ? driverView(trip) : null });
  } catch (error) {
    return handle(error);
  }
}
