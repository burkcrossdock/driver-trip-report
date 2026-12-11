import { requireAdmin } from "@/lib/auth";
import { getTrip } from "@/lib/data";
import {
  officeAddAdjustment,
  officeAddReceipt,
  officeAddStops,
  officeCloseTrip,
  officeDeleteAdjustment,
  officeUpdateAdjustment,
  officeDeleteReceipt,
  officeDeleteStop,
  officeReorderStops,
  officeSetPhoto,
  officeSetStopPay,
  officeUpdateStop,
} from "@/lib/office";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { settleClosedTrip } from "@/lib/pay";
import {
  asRecord,
  parseCategory,
  parseCity,
  parseLocalDateTime,
  parseNotes,
  parseOdometer,
  parseOptionalMoney,
  parsePhoto,
  parseState,
  parseStopPayOverride,
  parseStopType,
  parseAdjustmentAmount,
  parseDate,
} from "@/lib/validate";

export const runtime = "nodejs";

function adjustmentDriver(trip: { isTeam: boolean; teamPayMode: string | null; driverId: string; coDriverId: string | null }, value: unknown): string | null {
  if (!(trip.isTeam && trip.teamPayMode === "split")) return null;
  if (typeof value !== "string" || value === "") return null;
  if (value !== trip.driverId && value !== trip.coDriverId) {
    throw new HttpError(400, "Choose a driver on this trip.");
  }
  return value;
}

function descriptionOf(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "Enter a short description.");
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < 2 || text.length > 80) throw new HttpError(400, "Describe the adjustment in 2 to 80 characters.");
  return text;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    const existing = await getTrip(id);
    if (!existing) throw new HttpError(404, "Trip not found.");
    const body = asRecord(await readBody(request));
    const confirmPaid = body.confirmPaid === true;
    const actor = { role: "admin" as const, label: "Office" };
    const action = body.action;

    if (action === "add-stops") {
      if (!Array.isArray(body.stops) || body.stops.length === 0) throw new HttpError(400, "Add at least one stop.");
      const stops = body.stops.map((item) => {
        const stop = asRecord(item);
        return {
          city: parseCity(stop.city),
          state: parseState(stop.state),
          stopType: parseStopType(stop.stopType),
          occurredLocal: parseLocalDateTime(stop.occurredLocal),
        };
      });
      await officeAddStops(id, actor, confirmPaid, stops);
    } else if (action === "update-stop") {
      const stopId = typeof body.stopId === "string" ? body.stopId : "";
      if (!isUuid(stopId)) throw new HttpError(404, "That stop is not on this trip.");
      await officeUpdateStop(id, actor, confirmPaid, stopId, {
        city: parseCity(body.city),
        state: parseState(body.state),
        stopType: parseStopType(body.stopType),
        occurredLocal: parseLocalDateTime(body.occurredLocal),
        payOverride: parseStopPayOverride(body.payOverride),
      });
    } else if (action === "set-stop-pay") {
      const stopId = typeof body.stopId === "string" ? body.stopId : "";
      if (!isUuid(stopId)) throw new HttpError(404, "That stop is not on this trip.");
      await officeSetStopPay(id, actor, confirmPaid, stopId, parseStopPayOverride(body.payOverride));
    } else if (action === "delete-stop") {
      const stopId = typeof body.stopId === "string" ? body.stopId : "";
      if (!isUuid(stopId)) throw new HttpError(404, "That stop is not on this trip.");
      await officeDeleteStop(id, actor, confirmPaid, stopId);
    } else if (action === "reorder") {
      if (!Array.isArray(body.orderedIds) || body.orderedIds.some((item) => typeof item !== "string" || !isUuid(item))) {
        throw new HttpError(400, "The stop list changed. Reload and try again.");
      }
      await officeReorderStops(id, actor, confirmPaid, body.orderedIds);
    } else if (action === "photo") {
      const kind = body.kind === "end_odometer" ? "end_odometer" : body.kind === "start_odometer" ? "start_odometer" : "";
      if (!kind) throw new HttpError(400, "Choose the starting or ending odometer photo.");
      const photo = parsePhoto(body.photo, "The odometer photo", true);
      if (!photo) throw new HttpError(400, "The odometer photo is required.");
      await officeSetPhoto(id, actor, confirmPaid, kind, photo);
    } else if (action === "add-receipt") {
      const photo = parsePhoto(body.photo, "The receipt photo", true);
      if (!photo) throw new HttpError(400, "The receipt photo is required.");
      await officeAddReceipt(id, actor, confirmPaid, {
        category: parseCategory(body.category),
        amount: parseOptionalMoney(body.amount, "the receipt"),
        photo,
      });
    } else if (action === "delete-receipt") {
      const receiptId = typeof body.receiptId === "string" ? body.receiptId : "";
      if (!isUuid(receiptId)) throw new HttpError(404, "That receipt is not on this trip.");
      await officeDeleteReceipt(id, actor, confirmPaid, receiptId);
    } else if (action === "add-adjustment") {
      await officeAddAdjustment(id, actor, confirmPaid, {
        description: descriptionOf(body.description),
        amount: parseAdjustmentAmount(body.amount),
        adjustmentDate: parseDate(body.adjustmentDate, "the adjustment date"),
        driverId: adjustmentDriver(existing, body.driverId),
      });
    } else if (action === "update-adjustment") {
      const adjustmentId = typeof body.adjustmentId === "string" ? body.adjustmentId : "";
      if (!isUuid(adjustmentId)) throw new HttpError(404, "That adjustment is not on this trip.");
      await officeUpdateAdjustment(id, actor, confirmPaid, adjustmentId, {
        description: descriptionOf(body.description),
        amount: parseAdjustmentAmount(body.amount),
        adjustmentDate: parseDate(body.adjustmentDate, "the adjustment date"),
        driverId: adjustmentDriver(existing, body.driverId),
      });
    } else if (action === "delete-adjustment") {
      const adjustmentId = typeof body.adjustmentId === "string" ? body.adjustmentId : "";
      if (!isUuid(adjustmentId)) throw new HttpError(404, "That adjustment is not on this trip.");
      await officeDeleteAdjustment(id, actor, confirmPaid, adjustmentId);
    } else if (action === "close") {
      const endDate = parseDate(body.endDate, "the end date");
      const endOdometer = parseOdometer(body.endOdometer, "the ending miles");
      if (endDate < existing.startDate) throw new HttpError(400, "End date can't be before the start date.");
      if (endOdometer < existing.startOdometer) throw new HttpError(400, "Ending miles can't be less than starting miles.");
      await officeCloseTrip(id, actor, confirmPaid, {
        endDate,
        endOdometer,
        endPhoto: parsePhoto(body.endPhoto, "A photo of the ending odometer", false),
        notes: parseNotes(body.notes),
      });
    } else {
      throw new HttpError(400, "That change is not recognized.");
    }

    const trip = await getTrip(id);
    return json({ trip, settlement: trip ? settleClosedTrip(trip) : null });
  } catch (error) {
    return handle(error);
  }
}
