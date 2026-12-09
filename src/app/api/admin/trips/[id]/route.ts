import { requireAdmin } from "@/lib/auth";
import { getTrip, updateTripOffice } from "@/lib/data";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { settleClosedTrip } from "@/lib/pay";
import { asRecord, parseNotes, parseOptionalInt, parseOptionalMoney, parsePaidVia, parseRate } from "@/lib/validate";
import { parseDate } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    const trip = await getTrip(id);
    if (!trip) throw new HttpError(404, "Trip not found.");
    return json({ trip, settlement: settleClosedTrip(trip) });
  } catch (error) {
    return handle(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    const existing = await getTrip(id);
    if (!existing) throw new HttpError(404, "Trip not found.");
    const body = asRecord(await readBody(request));
    const paidOn = body.paidOn == null || body.paidOn === "" ? null : parseDate(body.paidOn, "the paid date");
    const paidVia = parsePaidVia(body.paidVia);
    if ((paidOn == null) !== (paidVia == null)) {
      throw new HttpError(400, "Enter the paid date and choose ACH or Zelle.");
    }
    await updateTripOffice(id, {
      payRate: parseRate(body.payRate),
      tips: parseOptionalMoney(body.tips, "tips") ?? 0,
      paidStopCountOverride: parseOptionalInt(body.paidStopCountOverride, "Paid stop count", 500),
      stopPayOverride: parseOptionalMoney(body.stopPayOverride, "stop pay"),
      reimburseOverride: parseOptionalMoney(body.reimburseOverride, "reimbursements"),
      notes: parseNotes(body.notes),
      paidOn,
      paidVia,
    });
    const trip = await getTrip(id);
    return json({ trip, settlement: trip ? settleClosedTrip(trip) : null });
  } catch (error) {
    return handle(error);
  }
}
