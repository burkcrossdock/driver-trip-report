import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPayouts, driverCanAccess, normalizeTeam, splitCents } from "./team";

const base = {
  driverId: "d1",
  driverName: "Dyan",
  coDriverId: "d2",
  coDriverName: "Rena",
  miles: 101,
  mileagePay: 65.65,
  stopPay: 25,
  tips: 0,
  reimburse: 0,
  adjustments: [] as Array<{ amount: number; driverId: string | null }>,
};

test("a solo trip pays the driver 100 percent", () => {
  const payouts = buildPayouts({ ...base, isTeam: false, coDriverId: null, coDriverName: null, teamPayMode: null, teamPayRecipientId: null });
  assert.equal(payouts.length, 1);
  assert.equal(payouts[0]?.sharePercent, 100);
  assert.equal(payouts[0]?.totalPay, 90.65);
});

test("split pay gives the primary driver the extra cent and keeps the total", () => {
  const payouts = buildPayouts({
    ...base,
    isTeam: true,
    teamPayMode: "split",
    teamPayRecipientId: null,
    adjustments: [
      { amount: -10, driverId: null },
      { amount: -5, driverId: "d2" },
    ],
  });
  assert.equal(splitCents(6565)[0] + splitCents(6565)[1], 6565);
  assert.equal(payouts[0]?.mileagePay, 32.83);
  assert.equal(payouts[1]?.mileagePay, 32.82);
  assert.equal(payouts[0]?.miles, 50.5);
  assert.equal(payouts[1]?.adjustments, -10);
  assert.equal(payouts[0]?.adjustments, -5);
  const sum = Math.round(payouts.reduce((total, payout) => total + payout.totalPay, 0) * 100);
  assert.equal(sum, 6565 + 2500 - 1500);
});

test("pay to one person gives that driver the full total", () => {
  const payouts = buildPayouts({
    ...base,
    isTeam: true,
    teamPayMode: "single",
    teamPayRecipientId: "d2",
    adjustments: [{ amount: -4, driverId: "d1" }],
  });
  assert.equal(payouts.length, 1);
  assert.equal(payouts[0]?.driverName, "Rena");
  assert.equal(payouts[0]?.sharePercent, 100);
  assert.equal(payouts[0]?.totalPay, 86.65);
});

test("a co-driver can open the shared trip", () => {
  const trip = { driverId: "d1", isTeam: true, coDriverId: "d2" };
  assert.equal(driverCanAccess(trip, "d2"), true);
  assert.equal(driverCanAccess({ ...trip, isTeam: false }, "d2"), false);
});

test("solo clears team fields and a team trip needs a different co-driver", () => {
  assert.deepEqual(normalizeTeam({
    isTeam: false,
    driverId: "d1",
    coDriverId: "d2",
    teamPayMode: "split",
    teamPayRecipientId: null,
    requirePayChoice: true,
  }), { isTeam: false, coDriverId: null, teamPayMode: null, teamPayRecipientId: null });
  assert.throws(() => normalizeTeam({
    isTeam: true,
    driverId: "d1",
    coDriverId: "d1",
    teamPayMode: "split",
    teamPayRecipientId: null,
    requirePayChoice: false,
  }));
});
