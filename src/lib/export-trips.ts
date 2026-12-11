import { queryTrips, type TripQuery } from "./data";
import { settleClosedTrip, sheetRecord, stopPayText, toCsv, type Settlement } from "./pay";
import { buildPayouts } from "./team";
import type { TripView } from "./types";

export type ExportedTrip = {
  trip: TripView;
  pay: Settlement;
  sheet: ReturnType<typeof sheetRecord>;
};

export async function exportClosedTrips(query: TripQuery): Promise<ExportedTrip[]> {
  const trips = await queryTrips({ ...query, status: "closed", order: query.order ?? "asc", limit: 1000 });
  const exported: ExportedTrip[] = [];
  for (const trip of trips) {
    const pay = settleClosedTrip(trip);
    if (!pay || trip.endOdometer == null || !trip.endDate) continue;
    exported.push({
      trip,
      pay,
      sheet: sheetRecord(
        {
          startDate: trip.startDate,
          endDate: trip.endDate,
          driverName: trip.driverName,
          startOdometer: trip.startOdometer,
          endOdometer: trip.endOdometer,
          payRate: trip.payRate,
          paidOn: trip.paidOn,
          paidVia: trip.paidVia,
          adjustments: trip.adjustments,
          isTeam: trip.isTeam,
          coDriverName: trip.coDriverName,
          teamPayMode: trip.teamPayMode,
          teamPayRecipientName: trip.teamPayRecipientName,
        },
        pay,
      ),
    });
  }
  return exported;
}

export function tripsToCsv(rows: ExportedTrip[]): string {
  return toCsv(rows.map((row) => row.sheet));
}

export function publicTrip(row: ExportedTrip) {
  return {
    id: row.trip.id,
    truck: row.trip.truckNumber,
    driver: row.trip.driverName,
    sheet: row.sheet,
    notes: row.trip.notes,
    stops: row.trip.stops.map((stop, index) => ({
      position: stop.position,
      when: stop.occurredLocal,
      city: stop.city,
      state: stop.state,
      type: stop.stopType,
      paid: row.pay.stopResults[index]?.paid ?? false,
      pay: row.pay.stopResults[index]?.pay ?? 0,
      payLabel: stopPayText(row.pay.stopResults[index]),
      payOverride: row.pay.stopResults[index]?.isPayOverride ? row.pay.stopResults[index]?.pay ?? null : null,
      isPayOverride: row.pay.stopResults[index]?.isPayOverride === true,
    })),
    receipts: row.trip.receipts.map((receipt) => ({
      category: receipt.category,
      amount: receipt.amount,
    })),
    adjustments: row.trip.adjustments.map((item) => ({
      description: item.description,
      amount: item.amount,
      date: item.adjustmentDate ?? item.createdOn,
      driverId: item.driverId,
    })),
    isTeam: row.trip.isTeam,
    coDriverId: row.trip.coDriverId,
    coDriverName: row.trip.coDriverName,
    teamPayMode: row.trip.teamPayMode,
    teamPayRecipientId: row.trip.teamPayRecipientId,
    teamPayRecipientName: row.trip.teamPayRecipientName,
    payouts: buildPayouts({
      driverId: row.trip.driverId,
      driverName: row.trip.driverName,
      coDriverId: row.trip.coDriverId,
      coDriverName: row.trip.coDriverName,
      isTeam: row.trip.isTeam,
      teamPayMode: row.trip.teamPayMode,
      teamPayRecipientId: row.trip.teamPayRecipientId,
      miles: row.pay.totalMiles,
      mileagePay: row.pay.perMile,
      stopPay: row.pay.stopPay,
      tips: row.pay.tips,
      reimburse: row.pay.reimburse,
      adjustments: row.trip.adjustments.map((item) => ({ amount: item.amount, driverId: item.driverId })),
    }),
  };
}
