import { requireDriver } from "@/lib/auth";
import { deleteStop, getTrip, updateStop } from "@/lib/data";
import { recordAudit } from "@/lib/office";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { driverView } from "@/lib/driver-view";
import { driverCanAccess } from "@/lib/team";
import { asRecord, driverStopFields, parseCity, parseLocalDateTime, parseState, parseStopType } from "@/lib/validate";

export const runtime = "nodejs";

async function ids(request: Request, context: { params: Promise<{ id: string; stopId: string }> }) {
  const session = await requireDriver(request);
  if (session instanceof Response) return session;
  const { id, stopId } = await context.params;
  if (!isUuid(id) || !isUuid(stopId)) throw new HttpError(404, "Stop not found.");
  const trip = await getTrip(id);
  if (!trip || !driverCanAccess(trip, session.driverId)) throw new HttpError(404, "Trip not found.");
  if (trip.status !== "open") throw new HttpError(400, "This trip is closed.");
  return { session, trip, stopId };
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string; stopId: string }> }) {
  try {
    const owned = await ids(request, context);
    if (owned instanceof Response) return owned;
    const body = asRecord(await readBody(request));
    const stop = driverStopFields({
      city: parseCity(body.city),
      state: parseState(body.state),
      stopType: parseStopType(body.stopType),
      occurredLocal: parseLocalDateTime(body.occurredLocal),
      payOverride: body.payOverride,
    });
    await updateStop(owned.trip.id, owned.session.driverId, owned.stopId, stop);
    await recordAudit(owned.trip.id, { role: "driver", label: owned.session.driverName }, `Edited stop: ${stop.city}, ${stop.state} ${stop.stopType}.`);
    const trip = await getTrip(owned.trip.id);
    return json({ trip: trip ? driverView(trip) : null });
  } catch (error) {
    return handle(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string; stopId: string }> }) {
  try {
    const owned = await ids(request, context);
    if (owned instanceof Response) return owned;
    await deleteStop(owned.trip.id, owned.session.driverId, owned.stopId);
    await recordAudit(owned.trip.id, { role: "driver", label: owned.session.driverName }, "Deleted a stop.");
    const trip = await getTrip(owned.trip.id);
    return json({ trip: trip ? driverView(trip) : null });
  } catch (error) {
    return handle(error);
  }
}
