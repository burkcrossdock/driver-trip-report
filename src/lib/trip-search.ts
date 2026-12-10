import { settleClosedTrip } from "./pay";
import type { TripView } from "./types";

function likePattern(token: string): string {
  return `%${token.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** SQL fragment for the office search box. Name matches any part. Digits also match a truck number. */
export function tripSearchSql(q: string): { sql: string; params: string[] } | null {
  const text = q.trim().slice(0, 80);
  if (!text) return null;
  if (/^\d+$/.test(text)) {
    const pattern = likePattern(text);
    return {
      sql: "(tr.number like ? escape '\\' or lower(d.name) like lower(?) escape '\\')",
      params: [pattern, pattern],
    };
  }
  const tokens = text.split(/\s+/);
  return {
    sql: tokens.map(() => "lower(d.name) like lower(?) escape '\\'").join(" and "),
    params: tokens.map(likePattern),
  };
}

export type TripSummary = {
  count: number;
  miles: number;
  pay: number;
  paid: number;
  unpaid: number;
};

export function listOffset(raw: string): number {
  if (!/^\d+$/.test(raw)) return 0;
  return Math.min(Number(raw), 100_000);
}

export function summarizeTrips(trips: TripView[]): TripSummary {
  let miles = 0;
  let pay = 0;
  let paid = 0;
  for (const trip of trips) {
    if (trip.paidOn) paid += 1;
    const settlement = settleClosedTrip(trip);
    if (!settlement) continue;
    miles += settlement.totalMiles;
    pay += settlement.totalPay;
  }
  return { count: trips.length, miles, pay, paid, unpaid: trips.length - paid };
}
