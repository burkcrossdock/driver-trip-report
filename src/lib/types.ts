export type StopView = {
  id: string;
  position: number;
  occurredLocal: string;
  city: string;
  state: string;
  stopType: "pickup" | "delivery" | "parking" | "repair_shop" | "home";
  payOverride: number | null;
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
  /** Office date. Null on adjustments saved before dates existed. */
  adjustmentDate: string | null;
  /** Pacific calendar date from created_at, used when adjustmentDate is null. */
  createdOn: string | null;
  /** Set when a split-team adjustment belongs to one driver. Null means shared. */
  driverId: string | null;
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
  closedAt: string | null;
  isTeam: boolean;
  coDriverId: string | null;
  coDriverName: string | null;
  teamPayMode: "split" | "single" | null;
  teamPayRecipientId: string | null;
  teamPayRecipientName: string | null;
  stops: StopView[];
  receipts: ReceiptView[];
  adjustments: AdjustmentView[];
  audit: AuditView[];
};

export type DriverPayStatus = "open" | "submitted" | "paid";

export type DriverPay = {
  totalMiles: number;
  days: number;
  payRate: number;
  perMile: number;
  stopPay: number;
  paidStops: number;
  freeStops: number;
  tips: number;
  taxableIncome: number;
  reimburse: number;
  adjustments: { description: string; amount: number; date: string | null }[];
  adjustmentTotal: number;
  totalPay: number;
  paidOn: string;
  paidVia: "ACH" | "Zelle";
  payouts: import("./team").Payout[];
};

export type DriverTrip = {
  id: string;
  status: "open" | "closed";
  payStatus: DriverPayStatus;
  driverId: string;
  driverName: string;
  coDriverId: string | null;
  teamPayRecipientId: string | null;
  truckNumber: string;
  startDate: string;
  startOdometer: number;
  startPhotoId: string | null;
  endDate: string | null;
  endOdometer: number | null;
  endPhotoId: string | null;
  notes: string;
  isTeam: boolean;
  coDriverName: string | null;
  teamPayMode: "split" | "single" | null;
  teamPayRecipientName: string | null;
  stops: StopView[];
  receipts: ReceiptView[];
  pay: DriverPay | null;
};

export type DriverTripSummary = {
  id: string;
  truckNumber: string;
  startDate: string;
  endDate: string | null;
  payStatus: DriverPayStatus;
  totalPay: number | null;
  isTeam: boolean;
  coDriverName: string | null;
};

export type DriverRow = {
  id: string;
  name: string;
  payRate: number;
  active: boolean;
  hasPin: boolean;
  phone: string | null;
  lockedUntil: string | null;
};

export type TruckRow = {
  id: string;
  number: string;
  active: boolean;
  /** Ending miles of the most recently closed trip on this truck, if there is one. */
  lastEndMiles: number | null;
};
