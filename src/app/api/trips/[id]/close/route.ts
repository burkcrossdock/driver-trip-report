import { requireDriver } from "@/lib/auth";
import { closeTrip, getTrip, listDriverOptions } from "@/lib/data";
import { recordAudit } from "@/lib/office";
import { MAX_RECEIPTS } from "@/lib/constants";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { driverView } from "@/lib/driver-view";
import { notifyTripClosed } from "@/lib/webhook";
import { driverCanAccess, normalizeTeam } from "@/lib/team";
import { asRecord, parseCategory, parseDate, parseNotes, parseOdometer, parseOptionalMoney, parsePhoto } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireDriver(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    const trip = await getTrip(id);
    if (!trip || !driverCanAccess(trip, session.driverId)) throw new HttpError(404, "Trip not found.");
    if (trip.status !== "open") throw new HttpError(400, "This trip is already closed.");
    const body = asRecord(await readBody(request));
    const endDate = parseDate(body.endDate, "the end date");
    if (endDate < trip.startDate) throw new HttpError(400, "End date can't be before the start date.");
    const endOdometer = parseOdometer(body.endOdometer, "the ending miles");
    if (endOdometer < trip.startOdometer) {
      throw new HttpError(400, "Ending miles can't be less than starting miles.");
    }
    const endPhoto = parsePhoto(body.endPhoto, "A photo of the ending odometer", false);
    const notes = parseNotes(body.notes);
    if (!Array.isArray(body.receipts)) throw new HttpError(400, "Receipts were not valid.");
    if (body.receipts.length > MAX_RECEIPTS) {
      throw new HttpError(400, `You can add up to ${MAX_RECEIPTS} receipts.`);
    }
    const receipts = body.receipts.map((item) => {
      const receipt = asRecord(item);
      const photo = parsePhoto(receipt.photo, "Each receipt photo", true);
      if (!photo) throw new HttpError(400, "Each receipt needs a photo.");
      return {
        category: parseCategory(receipt.category),
        amount: parseOptionalMoney(receipt.amount, "the receipt"),
        photo,
      };
    });
    const isTeam = body.isTeam == null ? trip.isTeam : body.isTeam === true;
    const coDriverId = body.coDriverId == null ? trip.coDriverId : (typeof body.coDriverId === "string" ? body.coDriverId : null);
    if (isTeam) {
      const teammates = await listDriverOptions();
      if (!teammates.some((person) => person.id === coDriverId)) {
        throw new HttpError(400, "Pick a co-driver who is not you.");
      }
    }
    const team = normalizeTeam({
      isTeam,
      driverId: trip.driverId,
      coDriverId,
      teamPayMode: typeof body.teamPayMode === "string" ? body.teamPayMode : trip.teamPayMode,
      teamPayRecipientId: typeof body.teamPayRecipientId === "string" ? body.teamPayRecipientId : trip.teamPayRecipientId,
      requirePayChoice: true,
    });
    await closeTrip(id, session.driverId, { endDate, endOdometer, endPhoto, notes, receipts, ...team });
    await recordAudit(id, { role: "driver", label: session.driverName }, `Closed the trip at ${endOdometer} miles.`);
    const updated = await getTrip(id);
    if (updated?.status === "closed") notifyTripClosed(updated);
    return json({ trip: updated ? driverView(updated) : null });
  } catch (error) {
    return handle(error);
  }
}
