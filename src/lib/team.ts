import { HttpError } from "./http";

export type TeamPayMode = "split" | "single";

export type TeamSettings = {
  isTeam: boolean;
  coDriverId: string | null;
  teamPayMode: TeamPayMode | null;
  teamPayRecipientId: string | null;
};

export function driverCanAccess(
  trip: { driverId: string; isTeam: boolean; coDriverId: string | null },
  driverId: string,
): boolean {
  return trip.driverId === driverId || (trip.isTeam && trip.coDriverId === driverId);
}

export function normalizeTeam(input: {
  isTeam: boolean;
  driverId: string;
  coDriverId: string | null;
  teamPayMode: string | null;
  teamPayRecipientId: string | null;
  requirePayChoice: boolean;
}): TeamSettings {
  if (!input.isTeam) {
    return { isTeam: false, coDriverId: null, teamPayMode: null, teamPayRecipientId: null };
  }
  if (!input.coDriverId || input.coDriverId === input.driverId) {
    throw new HttpError(400, "Pick a co-driver who is not the main driver.");
  }
  let mode = input.teamPayMode;
  if (mode !== "split" && mode !== "single") {
    if (input.requirePayChoice) throw new HttpError(400, "Choose split pay or pay to 1 person.");
    mode = "split";
  }
  if (mode === "single") {
    if (input.teamPayRecipientId !== input.driverId && input.teamPayRecipientId !== input.coDriverId) {
      throw new HttpError(400, "Choose which driver receives the pay.");
    }
    return {
      isTeam: true,
      coDriverId: input.coDriverId,
      teamPayMode: "single",
      teamPayRecipientId: input.teamPayRecipientId,
    };
  }
  return { isTeam: true, coDriverId: input.coDriverId, teamPayMode: "split", teamPayRecipientId: null };
}

export type Payout = {
  driverId: string;
  driverName: string;
  sharePercent: 50 | 100;
  miles: number;
  mileagePay: number;
  stopPay: number;
  adjustments: number;
  tips: number;
  reimburse: number;
  totalPay: number;
};

export type PayoutTrip = {
  driverId: string;
  driverName: string;
  coDriverId: string | null;
  coDriverName: string | null;
  isTeam: boolean;
  teamPayMode: TeamPayMode | null;
  teamPayRecipientId: string | null;
  miles: number;
  mileagePay: number;
  stopPay: number;
  tips: number;
  reimburse: number;
  adjustments: Array<{ amount: number; driverId: string | null }>;
};

function cents(amount: number): number {
  return Math.round(amount * 100);
}

function dollars(cents: number): number {
  return cents / 100;
}

/** Primary driver receives the extra cent when a total does not divide evenly. */
export function splitCents(totalCents: number): [number, number] {
  const primary = Math.ceil(totalCents / 2);
  return [primary, totalCents - primary];
}

function entry(driverId: string, driverName: string, share: 50 | 100, parts: {
  miles: number;
  mileagePay: number;
  stopPay: number;
  adjustments: number;
  tips: number;
  reimburse: number;
}): Payout {
  return {
    driverId,
    driverName,
    sharePercent: share,
    ...parts,
    totalPay: dollars(cents(parts.mileagePay) + cents(parts.stopPay) + cents(parts.adjustments) + cents(parts.tips) + cents(parts.reimburse)),
  };
}

export function buildPayouts(input: PayoutTrip): Payout[] {
  const full = {
    miles: input.miles,
    mileagePay: input.mileagePay,
    stopPay: input.stopPay,
    adjustments: dollars(input.adjustments.reduce((sum, item) => sum + cents(item.amount), 0)),
    tips: input.tips,
    reimburse: input.reimburse,
  };
  if (!input.isTeam || !input.coDriverId || !input.coDriverName) {
    return [entry(input.driverId, input.driverName, 100, full)];
  }
  if (input.teamPayMode === "single") {
    const recipientId = input.teamPayRecipientId === input.coDriverId ? input.coDriverId : input.driverId;
    const recipientName = recipientId === input.coDriverId ? input.coDriverName : input.driverName;
    return [entry(recipientId, recipientName, 100, full)];
  }
  const [mileCents, mileRest] = splitCents(cents(input.mileagePay));
  const [stopCents, stopRest] = splitCents(cents(input.stopPay));
  const [tipCents, tipRest] = splitCents(cents(input.tips));
  const [reimburseCents, reimburseRest] = splitCents(cents(input.reimburse));
  let primaryAdjust = 0;
  let coAdjust = 0;
  for (const item of input.adjustments) {
    const amount = cents(item.amount);
    if (item.driverId === input.driverId) primaryAdjust += amount;
    else if (item.driverId === input.coDriverId) coAdjust += amount;
    else {
      const [primary, co] = splitCents(amount);
      primaryAdjust += primary;
      coAdjust += co;
    }
  }
  return [
    entry(input.driverId, input.driverName, 50, {
      miles: input.miles / 2,
      mileagePay: dollars(mileCents),
      stopPay: dollars(stopCents),
      adjustments: dollars(primaryAdjust),
      tips: dollars(tipCents),
      reimburse: dollars(reimburseCents),
    }),
    entry(input.coDriverId, input.coDriverName, 50, {
      miles: input.miles / 2,
      mileagePay: dollars(mileRest),
      stopPay: dollars(stopRest),
      adjustments: dollars(coAdjust),
      tips: dollars(tipRest),
      reimburse: dollars(reimburseRest),
    }),
  ];
}
