export type StopView = {
  id: string;
  position: number;
  occurredLocal: string;
  city: string;
  state: string;
  stopType: "pickup" | "delivery";
};

export type ReceiptView = {
  id: string;
  category: string;
  amount: number | null;
  photoId: string | null;
};

export type AdjustmentView = {
  id: string;
  description: string;
  amount: number;
};

export type AuditView = {
  id: string;
  actor: "admin" | "driver";
  actorLabel: string;
  summary: string;
  createdAt: string;
};

export type TripView = {
  id: string;
  status: "open" | "closed";
  driverId: string;
  driverName: string;
  driverCurrentRate: number;
  payRate: number;
  truckId: string;
  truckNumber: string;
  startDate: string;
  startOdometer: number;
  startPhotoId: string | null;
  endDate: string | null;
  endOdometer: number | null;
  endPhotoId: string | null;
  notes: string;
  tips: number;
  paidStopCountOverride: number | null;
  stopPayOverride: number | null;
  reimburseOverride: number | null;
  paidOn: string | null;
  paidVia: "ACH" | "Zelle" | null;
  stops: StopView[];
  receipts: ReceiptView[];
  adjustments: AdjustmentView[];
  audit: AuditView[];
};

export type DriverTrip = {
  id: string;
  status: "open" | "closed";
  driverName: string;
  truckNumber: string;
  startDate: string;
  startOdometer: number;
  startPhotoId: string | null;
  endDate: string | null;
  endOdometer: number | null;
  endPhotoId: string | null;
  notes: string;
  stops: StopView[];
  receipts: ReceiptView[];
};

export type DriverRow = {
  id: string;
  name: string;
  payRate: number;
  active: boolean;
  hasPin: boolean;
  lockedUntil: string | null;
};

export type TruckRow = {
  id: string;
  number: string;
  active: boolean;
};

export function driverView(trip: TripView): DriverTrip {
  return {
    id: trip.id,
    status: trip.status,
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
    receipts: trip.receipts,
  };
}
