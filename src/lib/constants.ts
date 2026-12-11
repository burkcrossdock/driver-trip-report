export const DEFAULT_PAY_RATE = 0.65;
export const STOP_PAY_DOLLARS = 25;
export const MAX_STOPS = 40;
export const MAX_RECEIPTS = 12;
export const PIN_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

export const RECEIPT_CATEGORIES = [
  { id: "tolls", label: "Tolls" },
  { id: "lumpers", label: "Lumpers" },
  { id: "scales", label: "Scales" },
  { id: "truck_wash", label: "Truck wash" },
  { id: "fuel", label: "Fuel" },
  { id: "motel", label: "Motel" },
  { id: "repairs", label: "Repairs" },
  { id: "other", label: "Other" },
] as const;

export type ReceiptCategory = (typeof RECEIPT_CATEGORIES)[number]["id"];

export const QUICK_STOPS = [
  { city: "Miraloma", state: "CA", label: "Miraloma, CA (WH)" },
  { city: "Farmers Branch", state: "TX", label: "Farmers Branch, TX (WH)" },
] as const;

export const SHEET_COLUMNS = [
  "TRIP START",
  "TRIP END",
  "DAYS",
  "DRIVER",
  "MILES START",
  "MILES END",
  "TOTAL MILES",
  "PAY RATE",
  "REIMBURSE",
  "STOP PAY",
  "PER MILE $",
  "TIPS",
  "TAXABLE INCOME",
  "ADJUSTMENTS",
  "ADJUSTMENT NOTES",
  "TOTAL PAY",
  "PAID BY",
  "PAID VIA",
  "TEAM",
  "CO-DRIVER",
  "PAY MODE",
  "PAY RECIPIENT",
] as const;

export type SheetColumn = (typeof SHEET_COLUMNS)[number];
