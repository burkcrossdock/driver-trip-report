import { SHEET_COLUMNS, STOP_PAY_DOLLARS, type SheetColumn } from "./constants";
import { monthDay } from "./dates";
import { stateName, normalizeState } from "./states";

/** Recorded on the trip, but ignored by free-stop and $25 logic. Add new kinds here. */
export const NON_PAYING_STOP_TYPES = ["parking", "repair_shop", "home"] as const;

export type NonPayingStopType = (typeof NON_PAYING_STOP_TYPES)[number];

export type StopKind = "pickup" | "delivery" | NonPayingStopType;

const NON_PAYING = new Set<string>(NON_PAYING_STOP_TYPES);

export function isNonPayingStop(stopType: string): boolean {
  return NON_PAYING.has(stopType);
}

export function stopTypeLabel(stopType: string): string {
  if (stopType === "pickup") return "Pickup";
  if (stopType === "delivery") return "Delivery";
  if (stopType === "repair_shop") return "Repair Shop";
  if (stopType === "parking") return "Parking";
  if (stopType === "home") return "Home";
  return stopType;
}

export function formatStopDollars(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `$${rounded}` : `$${rounded.toFixed(2)}`;
}

export function stopPayText(result: { paid: boolean; nonPaying?: boolean; isPayOverride?: boolean; pay?: number } | undefined): string {
  if (result?.isPayOverride) return (result.pay ?? 0) === 0 ? "Free" : formatStopDollars(result.pay ?? 0);
  if (result?.nonPaying) return "no pay";
  return result?.paid ? "$25" : "Free";
}

export function stopPayClass(result: { paid: boolean; nonPaying?: boolean; isPayOverride?: boolean; pay?: number } | undefined): string {
  if (result?.isPayOverride) return (result.pay ?? 0) > 0 ? "badge badge-paid" : "badge badge-free";
  if (result?.nonPaying) return "badge badge-park";
  return result?.paid ? "badge badge-paid" : "badge badge-free";
}

export type PayStop = {
  state: string;
  stopType: StopKind;
  position?: number;
  payOverride?: number | null;
};

export type StopResult = {
  index: number;
  paid: boolean;
  nonPaying: boolean;
  isPayOverride: boolean;
  pay: number;
  reason: string;
};

export type StopPayResult = {
  paidStops: number;
  freeStops: number;
  stopPay: number;
  stopResults: StopResult[];
  lines: string[];
};

export type SettlementInput = {
  startDate: string;
  endDate: string;
  startOdometer: number;
  endOdometer: number;
  payRate: number;
  stops: PayStop[];
  receiptAmounts: Array<number | null>;
  tips: number;
  paidStopCountOverride: number | null;
  stopPayOverride: number | null;
  reimburseOverride: number | null;
  adjustments?: Array<{ description: string; amount: number; date?: string | null; adjustmentDate?: string | null; createdOn?: string | null }>;
};

export type Settlement = StopPayResult & {
  totalMiles: number;
  perMile: number;
  reimburse: number;
  tips: number;
  taxableIncome: number;
  totalPay: number;
  days: number;
  paidStopsUsed: number;
  usingStopCountOverride: boolean;
  usingStopPayOverride: boolean;
  usingReimburseOverride: boolean;
  adjustmentTotal: number;
};

export type SheetTrip = {
  startDate: string;
  endDate: string | null;
  driverName: string;
  startOdometer: number;
  endOdometer: number | null;
  payRate: number;
  paidOn: string | null;
  paidVia: string | null;
  isTeam?: boolean;
  coDriverName?: string | null;
  teamPayMode?: "split" | "single" | null;
  teamPayRecipientName?: string | null;
  adjustments?: Array<{ description: string; amount: number; date?: string | null; adjustmentDate?: string | null; createdOn?: string | null }>;
};

export function adjustmentDisplayDate(item: {
  date?: string | null;
  adjustmentDate?: string | null;
  createdOn?: string | null;
}): string | null {
  return item.date ?? item.adjustmentDate ?? item.createdOn ?? null;
}

export function adjustmentNotes(
  items: Array<{ description: string; amount: number; date?: string | null; adjustmentDate?: string | null; createdOn?: string | null }> = [],
): string {
  return items
    .map((item) => {
      const abs = Math.abs(item.amount);
      const digits = Number.isInteger(abs) ? String(abs) : abs.toFixed(2);
      const money = `${item.amount < 0 ? "-" : ""}$${digits}`;
      return [monthDay(adjustmentDisplayDate(item)), item.description, money].filter(Boolean).join(" ");
    })
    .join("; ");
}

function money(cents: number): number {
  return cents / 100;
}

export function formatMoney(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function formatPlainMoney(amount: number): string {
  return (Math.round(amount * 100) / 100).toFixed(2);
}

export function formatRate(rate: number): string {
  const rounded = Math.round(rate * 10000) / 10000;
  return String(rounded);
}

export function tripDays(start: string, end: string): number {
  const s = Date.parse(`${start.slice(0, 10)}T00:00:00Z`);
  const e = Date.parse(`${end.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return Math.round((e - s) / 86_400_000) + 1;
}

export function mileagePay(miles: number, rate: number): number {
  const rateTenThousandths = Math.round(rate * 10000);
  return money(Math.round((miles * rateTenThousandths) / 100));
}

export function receiptTotal(amounts: Array<number | null>): number {
  const cents = amounts.reduce<number>((sum, amount) => sum + (amount == null ? 0 : Math.round(amount * 100)), 0);
  return money(cents);
}

/**
 * Stops are grouped, in trip order, into consecutive runs of the same state.
 * In each run the first pickup and the first delivery are free. Every other
 * stop in that run is $25. Entering the state again starts a new run.
 */
export function calculateStopPay(stops: PayStop[]): StopPayResult {
  const ordered = stops.map((stop, index) => ({ stop, index }));
  ordered.sort((a, b) => (a.stop.position ?? a.index) - (b.stop.position ?? b.index) || a.index - b.index);

  const stopResults: StopResult[] = new Array(stops.length);
  const runs: { code: string; pickup: number; delivery: number }[] = [];
  let runCode = "";
  let seen = { pickup: 0, delivery: 0 };

  for (const item of ordered) {
    if (isNonPayingStop(item.stop.stopType)) {
      stopResults[item.index] = applyPayOverride({
        index: item.index,
        paid: false,
        nonPaying: true,
        isPayOverride: false,
        pay: 0,
        reason: `${stopTypeLabel(item.stop.stopType)} — no pay`,
      }, item.stop.payOverride);
      continue;
    }
    const code = normalizeState(item.stop.state) || item.stop.state.trim().toUpperCase() || "??";
    const kind = item.stop.stopType === "delivery" ? "delivery" : "pickup";
    if (code !== runCode) {
      if (runCode) runs.push({ code: runCode, pickup: seen.pickup, delivery: seen.delivery });
      runCode = code;
      seen = { pickup: 0, delivery: 0 };
    }
    seen[kind] += 1;
    const paid = seen[kind] > 1;
    const which = kind === "pickup" ? "pickup" : "delivery";
    const name = stateName(code) || code;
    stopResults[item.index] = applyPayOverride({
      index: item.index,
      paid,
      nonPaying: false,
      isPayOverride: false,
      pay: paid ? STOP_PAY_DOLLARS : 0,
      reason: paid ? `Extra ${name} ${which}` : `First ${name} ${which} is free`,
    }, item.stop.payOverride);
  }
  if (runCode) runs.push({ code: runCode, pickup: seen.pickup, delivery: seen.delivery });

  let paidStops = 0;
  let freeStops = 0;
  let nonPayingStops = 0;
  let stopPay = 0;
  let customStops = 0;
  for (const result of stopResults) {
    if (!result) continue;
    stopPay += result.pay;
    if (result.isPayOverride) customStops += 1;
    if (result.nonPaying) {
      nonPayingStops += 1;
      continue;
    }
    if (result.paid) paidStops += 1;
    else freeStops += 1;
  }

  const lines: string[] = [
    "Each time the trip enters a state, the first pickup and the first delivery in that stretch are free. Every other stop in that stretch is $25.",
  ];
  if (runs.length === 0) lines.push("No stops on this trip.");
  const runTotals = new Map<string, number>();
  for (const run of runs) runTotals.set(run.code, (runTotals.get(run.code) ?? 0) + 1);
  const runSeen = new Map<string, number>();
  for (const run of runs) {
    const number = (runSeen.get(run.code) ?? 0) + 1;
    runSeen.set(run.code, number);
    const name = stateName(run.code) || run.code;
    const title = (runTotals.get(run.code) ?? 1) > 1 ? `${name} stretch ${number}` : name;
    lines.push(sideLine(title, run.pickup, run.delivery));
  }
  if (nonPayingStops > 0) {
    lines.push(`${nonPayingStops} parking, repair shop, or home stop${nonPayingStops === 1 ? "" : "s"} — no pay. They do not change free pickups or deliveries.`);
  }
  if (customStops > 0) {
    lines.push(`Custom stop pay replaces the default on ${customStops} stop${customStops === 1 ? "" : "s"}. Stop pay is ${formatMoney(stopPay)}.`);
  } else {
    lines.push(`Paid stops: ${paidStops} × ${formatMoney(STOP_PAY_DOLLARS)} = ${formatMoney(paidStops * STOP_PAY_DOLLARS)}.`);
  }

  return {
    paidStops,
    freeStops,
    stopPay,
    stopResults,
    lines,
  };
}

function applyPayOverride(result: StopResult, override: number | null | undefined): StopResult {
  if (override == null) return result;
  return { ...result, pay: override, isPayOverride: true, reason: "Custom stop pay" };
}

function sideLine(name: string, pickup: number, delivery: number): string {
  const extraPickup = Math.max(0, pickup - 1);
  const extraDelivery = Math.max(0, delivery - 1);
  const paid = extraPickup + extraDelivery;
  const counts = `${pickup} pickup${pickup === 1 ? "" : "s"} and ${delivery} ${delivery === 1 ? "delivery" : "deliveries"}`;
  if (paid === 0) return `${name}: ${counts}. Those are free.`;
  const paidBits = [
    extraPickup ? `${extraPickup} pickup${extraPickup === 1 ? "" : "s"}` : "",
    extraDelivery ? `${extraDelivery} ${extraDelivery === 1 ? "delivery" : "deliveries"}` : "",
  ].filter(Boolean);
  return `${name}: ${counts}. Paid: ${paidBits.join(" and ")}.`;
}

export function settlement(input: SettlementInput): Settlement {
  if (input.endOdometer < input.startOdometer) {
    throw new Error("Ending miles can't be less than starting miles.");
  }
  const base = calculateStopPay(input.stops);
  const totalMiles = input.endOdometer - input.startOdometer;
  const perMile = mileagePay(totalMiles, input.payRate);
  const usingStopPayOverride = input.stopPayOverride != null;
  const usingPerStopPay = input.stops.some((stop) => stop.payOverride != null);
  const usingStopCountOverride = !usingStopPayOverride && !usingPerStopPay && input.paidStopCountOverride != null;
  const paidStopsUsed = usingStopPayOverride || usingPerStopPay
    ? base.paidStops
    : input.paidStopCountOverride ?? base.paidStops;
  const stopPayCents = usingStopPayOverride
    ? Math.round(input.stopPayOverride! * 100)
    : usingStopCountOverride
      ? paidStopsUsed * STOP_PAY_DOLLARS * 100
      : Math.round(base.stopPay * 100);
  const usingReimburseOverride = input.reimburseOverride != null;
  const reimburseCents = usingReimburseOverride
    ? Math.round(input.reimburseOverride! * 100)
    : Math.round(receiptTotal(input.receiptAmounts) * 100);
  const tipsCents = Math.round(input.tips * 100);
  const perMileCents = Math.round(perMile * 100);
  const taxableCents = perMileCents + stopPayCents + tipsCents;
  const adjustmentList = input.adjustments ?? [];
  const adjustmentCents = adjustmentList.reduce((sum, item) => sum + Math.round(item.amount * 100), 0);
  const lines = [...base.lines];
  if (usingStopCountOverride) {
    lines.push(`Office override: paid stop count set to ${input.paidStopCountOverride}.`);
  }
  if (usingStopPayOverride) {
    lines.push(`Office override: stop pay set to ${formatMoney(money(stopPayCents))}.`);
  }
  if (usingReimburseOverride) {
    lines.push(`Office override: reimbursements set to ${formatMoney(money(reimburseCents))}.`);
  }
  for (const item of adjustmentList) {
    const when = monthDay(adjustmentDisplayDate(item));
    lines.push(`Adjustment: ${when ? `${when} ` : ""}${item.description} ${formatMoney(item.amount)}.`);
  }
  return {
    ...base,
    lines,
    totalMiles,
    perMile,
    reimburse: money(reimburseCents),
    tips: money(tipsCents),
    stopPay: money(stopPayCents),
    taxableIncome: money(taxableCents),
    adjustmentTotal: money(adjustmentCents),
    totalPay: money(taxableCents + reimburseCents + adjustmentCents),
    days: tripDays(input.startDate, input.endDate),
    paidStopsUsed,
    usingStopCountOverride,
    usingStopPayOverride,
    usingReimburseOverride,
  };
}

export function sheetRecord(trip: SheetTrip, pay: Settlement): Record<SheetColumn, string | number> {
  return {
    "TRIP START": trip.startDate,
    "TRIP END": trip.endDate ?? "",
    DAYS: pay.days,
    DRIVER: trip.driverName,
    "MILES START": trip.startOdometer,
    "MILES END": trip.endOdometer ?? "",
    "TOTAL MILES": pay.totalMiles,
    "PAY RATE": formatRate(trip.payRate),
    REIMBURSE: formatPlainMoney(pay.reimburse),
    "STOP PAY": formatPlainMoney(pay.stopPay),
    "PER MILE $": formatPlainMoney(pay.perMile),
    TIPS: formatPlainMoney(pay.tips),
    "TAXABLE INCOME": formatPlainMoney(pay.taxableIncome),
    ADJUSTMENTS: formatPlainMoney(pay.adjustmentTotal),
    "ADJUSTMENT NOTES": adjustmentNotes(trip.adjustments),
    "TOTAL PAY": formatPlainMoney(pay.totalPay),
    "PAID BY": trip.paidOn ?? "",
    "PAID VIA": trip.paidVia ?? "",
    TEAM: trip.isTeam ? "Yes" : "",
    "CO-DRIVER": trip.coDriverName ?? "",
    "PAY MODE": trip.teamPayMode === "split" ? "Split 50/50" : trip.teamPayMode === "single" ? "Pay to 1 person" : "",
    "PAY RECIPIENT": trip.teamPayRecipientName ?? "",
  };
}

export function toCsv(rows: Record<SheetColumn, string | number>[]): string {
  const escape = (value: string | number) => {
    const text = String(value);
    if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
  };
  const header = SHEET_COLUMNS.map(escape).join(",");
  const body = rows.map((row) => SHEET_COLUMNS.map((column) => escape(row[column])).join(","));
  return `\uFEFF${[header, ...body].join("\r\n")}${rows.length ? "\r\n" : ""}`;
}

export function settleClosedTrip(trip: {
  startDate: string;
  endDate: string | null;
  startOdometer: number;
  endOdometer: number | null;
  payRate: number;
  tips: number;
  stops: PayStop[];
  receipts: { amount: number | null }[];
  paidStopCountOverride: number | null;
  stopPayOverride: number | null;
  reimburseOverride: number | null;
  adjustments?: Array<{ description: string; amount: number; date?: string | null }>;
}): Settlement | null {
  if (!trip.endDate || trip.endOdometer == null) return null;
  return settlement({
    startDate: trip.startDate,
    endDate: trip.endDate,
    startOdometer: trip.startOdometer,
    endOdometer: trip.endOdometer,
    payRate: trip.payRate,
    stops: trip.stops,
    receiptAmounts: trip.receipts.map((receipt) => receipt.amount),
    tips: trip.tips,
    paidStopCountOverride: trip.paidStopCountOverride,
    stopPayOverride: trip.stopPayOverride,
    reimburseOverride: trip.reimburseOverride,
    adjustments: trip.adjustments,
  });
}
