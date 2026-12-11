import { settleClosedTrip } from "./pay";
import type { DriverPay, DriverPayStatus, DriverTrip, DriverTripSummary, TripView } from "./types";

export function driverPayStatus(trip: Pick<TripView, "status" | "paidOn" | "paidVia">): DriverPayStatus {
  if (trip.status === "open") return "open";
  if (trip.paidOn && trip.paidVia) return "paid";
  return "submitted";
}

function paidBreakdown(trip: TripView): DriverPay | null {
  if (driverPayStatus(trip) !== "paid" || !trip.paidOn || !trip.paidVia) return null;
  const pay = settleClosedTrip(trip);
  if (!pay) return null;
  return {
    totalMiles: pay.totalMiles,
    days: pay.days,
    payRate: trip.payRate,
    perMile: pay.perMile,
    stopPay: pay.stopPay,
    paidStops: pay.paidStopsUsed,
    freeStops: pay.freeStops,
    tips: pay.tips,
    taxableIncome: pay.taxableIncome,
    reimburse: pay.reimburse,
    adjustments: trip.adjustments.map((item) => ({
      description: item.description,
      amount: item.amount,
      date: item.adjustmentDate ?? item.createdOn,
    })),
    adjustmentTotal: pay.adjustmentTotal,
    totalPay: pay.totalPay,
    paidOn: trip.paidOn,
    paidVia: trip.paidVia,
  };
}

/** Driver JSON. Pay dollars are included only after the office marks the trip paid. */
export function driverView(trip: TripView): DriverTrip {
  const pay = paidBreakdown(trip);
  return {
    id: trip.id,
    status: trip.status,
    payStatus: driverPayStatus(trip),
    driverName: trip.driverName,
    truckNumber: trip.truckNumber,
    startDate: trip.startDate,
    startOdometer: trip.startOdometer,
    startPhotoId: trip.startPhotoId,
    endDate: trip.endDate,
    endOdometer: trip.endOdometer,
    endPhotoId: trip.endPhotoId,
    notes: trip.notes,
    stops: trip.stops,
    receipts: trip.receipts.map((receipt) => ({
      id: receipt.id,
      category: receipt.category,
      amount: pay ? receipt.amount : null,
      photoId: receipt.photoId,
    })),
    pay,
  };
}

export function driverTripSummary(trip: TripView): DriverTripSummary {
  const pay = paidBreakdown(trip);
  return {
    id: trip.id,
    truckNumber: trip.truckNumber,
    startDate: trip.startDate,
    endDate: trip.endDate,
    payStatus: driverPayStatus(trip),
    totalPay: pay ? pay.totalPay : null,
  };
}
