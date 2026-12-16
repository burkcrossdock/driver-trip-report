import { requireAdmin } from "@/lib/auth";
import { getTrip } from "@/lib/data";
import { officeDeleteTrip, officeUpdateFields } from "@/lib/office";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { settleClosedTrip } from "@/lib/pay";
import { normalizeTeam } from "@/lib/team";
import { asRecord, parseDate, parseNotes, parseOdometer, parseOptionalInt, parseOptionalMoney, parsePaidVia, parseRate } from "@/lib/validate";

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
    const driverId = typeof body.driverId === "string" && isUuid(body.driverId) ? body.driverId : existing.driverId;
    const truckId = typeof body.truckId === "string" && isUuid(body.truckId) ? body.truckId : existing.truckId;
    const startDate = body.startDate == null || body.startDate === "" ? existing.startDate : parseDate(body.startDate, "the start date");
    const endDate = body.endDate == null || body.endDate === "" ? null : parseDate(body.endDate, "the end date");
    const startOdometer = body.startOdometer == null || body.startOdometer === ""
      ? existing.startOdometer
      : parseOdometer(body.startOdometer, "the starting miles");
    const endOdometer = body.endOdometer == null || body.endOdometer === ""
      ? null
      : parseOdometer(body.endOdometer, "the ending miles");
    const team = normalizeTeam({
      isTeam: body.isTeam == null ? existing.isTeam : body.isTeam === true,
      driverId,
      coDriverId: body.coDriverId == null ? existing.coDriverId : (typeof body.coDriverId === "string" && body.coDriverId ? body.coDriverId : null),
      teamPayMode: body.teamPayMode == null ? existing.teamPayMode : (typeof body.teamPayMode === "string" ? body.teamPayMode : null),
      teamPayRecipientId: body.teamPayRecipientId == null
        ? existing.teamPayRecipientId
        : (typeof body.teamPayRecipientId === "string" && body.teamPayRecipientId ? body.teamPayRecipientId : null),
      requirePayChoice: existing.status === "closed" || endDate != null,
    });
    await officeUpdateFields(id, { role: "admin", label: "Office" }, body.confirmPaid === true, {
      driverId,
      truckId,
      startDate,
      endDate,
      startOdometer,
      endOdometer,
      payRate: parseRate(body.payRate),
      tips: parseOptionalMoney(body.tips, "tips") ?? 0,
      paidStopCountOverride: parseOptionalInt(body.paidStopCountOverride, "Paid stop count", 500),
      stopPayOverride: parseOptionalMoney(body.stopPayOverride, "stop pay"),
      reimburseOverride: parseOptionalMoney(body.reimburseOverride, "reimbursements"),
      notes: parseNotes(body.notes),
      paidOn,
      paidVia,
      ...team,
    });
    const trip = await getTrip(id);
    return json({ trip, settlement: trip ? settleClosedTrip(trip) : null });
  } catch (error) {
    return handle(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const { id } = await context.params;
    if (!isUuid(id)) throw new HttpError(404, "Trip not found.");
    await officeDeleteTrip(id);
    return json({ ok: true });
  } catch (error) {
    return handle(error);
  }
}
