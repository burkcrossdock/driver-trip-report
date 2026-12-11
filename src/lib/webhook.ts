import { createHmac } from "node:crypto";
import { adjustmentDisplayDate, settleClosedTrip, stopPayText, stopTypeLabel } from "./pay";
import { buildPayouts } from "./team";
import type { TripView } from "./types";

const OFFICE_ORIGIN = "https://drivers.rdrunnerusa.com";

export type TripClosedPayload = {
  event: "trip.closed";
  tripId: string;
  driverName: string;
  truckNumber: string;
  startedAt: string;
  closedAt: string;
  startOdometer: number;
  endOdometer: number;
  miles: number;
  ratePerMile: number;
  mileagePay: number;
  stopPay: number;
  adjustmentsTotal: number;
  total: number;
  adjustments: Array<{ description: string; amount: number; date: string | null }>;
  stopCount: number;
  paidStopCount: number;
  officeUrl: string;
  isTeam: boolean;
  coDriverId: string | null;
  coDriverName: string | null;
  teamPayMode: "split" | "single" | null;
  teamPayRecipientId: string | null;
  teamPayRecipientName: string | null;
  payouts: ReturnType<typeof buildPayouts>;
  stops: Array<{
    position: number;
    city: string;
    state: string;
    type: string;
    label: string;
    pay: number;
    payLabel: string;
    payOverride: number | null;
    isPayOverride: boolean;
  }>;
};

function cents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function tripClosedPayload(trip: TripView): TripClosedPayload | null {
  const pay = settleClosedTrip(trip);
  if (!pay || trip.endOdometer == null) return null;
  return {
    event: "trip.closed",
    tripId: trip.id,
    driverName: trip.driverName,
    truckNumber: trip.truckNumber,
    startedAt: trip.startDate,
    closedAt: trip.closedAt ?? new Date().toISOString(),
    startOdometer: trip.startOdometer,
    endOdometer: trip.endOdometer,
    miles: pay.totalMiles,
    ratePerMile: cents(trip.payRate),
    mileagePay: cents(pay.perMile),
    stopPay: cents(pay.stopPay),
    adjustmentsTotal: cents(pay.adjustmentTotal),
    adjustments: trip.adjustments.map((item) => ({
      description: item.description,
      amount: cents(item.amount),
      date: adjustmentDisplayDate(item),
    })),
    total: cents(pay.totalPay),
    stopCount: trip.stops.length,
    paidStopCount: pay.paidStopsUsed,
    officeUrl: `${OFFICE_ORIGIN}/admin/trips/${trip.id}`,
    isTeam: trip.isTeam,
    coDriverId: trip.coDriverId,
    coDriverName: trip.coDriverName,
    teamPayMode: trip.teamPayMode,
    teamPayRecipientId: trip.teamPayRecipientId,
    teamPayRecipientName: trip.teamPayRecipientName,
    payouts: buildPayouts({
      driverId: trip.driverId,
      driverName: trip.driverName,
      coDriverId: trip.coDriverId,
      coDriverName: trip.coDriverName,
      isTeam: trip.isTeam,
      teamPayMode: trip.teamPayMode,
      teamPayRecipientId: trip.teamPayRecipientId,
      miles: pay.totalMiles,
      mileagePay: pay.perMile,
      stopPay: pay.stopPay,
      tips: pay.tips,
      reimburse: pay.reimburse,
      adjustments: trip.adjustments.map((item) => ({ amount: item.amount, driverId: item.driverId })),
    }),
    stops: trip.stops.map((stop, index) => {
      const result = pay.stopResults[index];
      return {
        position: stop.position,
        city: stop.city,
        state: stop.state,
        type: stop.stopType,
        label: stopTypeLabel(stop.stopType),
        pay: result?.pay ?? 0,
        payLabel: stopPayText(result),
        payOverride: result?.isPayOverride ? result.pay : null,
        isPayOverride: result?.isPayOverride === true,
      };
    }),
  };
}

export function signTripBody(rawBody: string, secret: string, timestamp = Math.floor(Date.now() / 1000)): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return `t=${timestamp},v1=${digest}`;
}

function webhookConfig(): { url: string; secret: string } | null {
  const url = process.env.TRIP_WEBHOOK_URL?.trim() ?? "";
  const secret = process.env.TRIP_WEBHOOK_SECRET?.trim() ?? "";
  if (!url || !secret) return null;
  return { url, secret };
}

export function signedTripBody(trip: TripView): { rawBody: string; signature: string } | null {
  const config = webhookConfig();
  const payload = tripClosedPayload(trip);
  if (!config || !payload) return null;
  const rawBody = JSON.stringify(payload);
  return { rawBody, signature: signTripBody(rawBody, config.secret) };
}

/** Does not throw. Skips when the webhook is not configured. */
export function notifyTripClosed(trip: TripView): void {
  const config = webhookConfig();
  const payload = tripClosedPayload(trip);
  if (!config || !payload) return;
  const rawBody = JSON.stringify(payload);
  const signature = signTripBody(rawBody, config.secret);
  void fetch(config.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-trip-signature": signature,
    },
    body: rawBody,
    signal: AbortSignal.timeout(5000),
  })
    .then((response) => {
      if (!response.ok) console.error(`trip webhook responded ${response.status}`);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "trip webhook failed";
      console.error(message);
    });
}

export async function postTripClosed(trip: TripView): Promise<{ ok: true; status: number } | { ok: false; error: string }> {
  const config = webhookConfig();
  const payload = tripClosedPayload(trip);
  if (!config) return { ok: false, error: "The trip webhook is not configured." };
  if (!payload) return { ok: false, error: "That trip is not closed yet." };
  const rawBody = JSON.stringify(payload);
  const signature = signTripBody(rawBody, config.secret);
  try {
    const response = await fetch(config.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-trip-signature": signature,
      },
      body: rawBody,
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return { ok: false, error: `The webhook responded ${response.status}.` };
    return { ok: true, status: response.status };
  } catch {
    return { ok: false, error: "The webhook did not respond." };
  }
}
