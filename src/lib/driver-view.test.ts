import assert from "node:assert/strict";
import { test } from "node:test";
import { driverTripSummary, driverView } from "./driver-view";
import type { TripView } from "./types";

function trip(overrides: Partial<TripView> = {}): TripView {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    status: "closed",
    driverId: "22222222-2222-4222-8222-222222222222",
    driverName: "Sample Driver",
    driverCurrentRate: 0.65,
    payRate: 0.65,
    truckId: "33333333-3333-4333-8333-333333333333",
    truckNumber: "518",
    startDate: "2026-11-28",
    startOdometer: 227415,
    startPhotoId: null,
    endDate: "2026-12-04",
    endOdometer: 232372,
    endPhotoId: null,
    notes: "",
    tips: 10,
    paidStopCountOverride: null,
    stopPayOverride: null,
    reimburseOverride: null,
    paidOn: null,
    paidVia: null,
    closedAt: "2026-12-04T18:00:00Z",
    isTeam: false,
    coDriverId: null,
    coDriverName: null,
    teamPayMode: null,
    teamPayRecipientId: null,
    teamPayRecipientName: null,
    stops: [
      { id: "a", position: 1, occurredLocal: "2026-11-28T08:00", city: "Arlington", state: "TX", stopType: "delivery", payOverride: null },
    ],
    receipts: [{ id: "r", category: "tolls", amount: 40.5, photoId: null }],
    adjustments: [{ id: "j", description: "advance deduction", amount: -50, adjustmentDate: "2026-12-03", createdOn: "2026-12-03", driverId: null }],
    audit: [],
    ...overrides,
  };
}

test("an unpaid closed trip sent to the driver has no pay dollars", () => {
  const view = driverView(trip());
  assert.equal(view.payStatus, "submitted");
  assert.equal(view.pay, null);
  assert.equal(view.receipts[0]?.amount, null);
  const json = JSON.stringify(view);
  assert.equal(json.includes("0.65"), false);
  assert.equal(json.includes("40.5"), false);
  assert.equal(json.includes("advance deduction"), false);
  assert.equal(json.includes("totalPay"), false);
  assert.equal(driverTripSummary(trip()).totalPay, null);
});

test("a paid trip includes the full breakdown and hides again when the paid mark is cleared", () => {
  const paid = trip({ paidOn: "2026-12-10", paidVia: "Zelle" });
  const view = driverView(paid);
  assert.equal(view.payStatus, "paid");
  assert.equal(view.pay?.totalMiles, 4957);
  assert.equal(view.pay?.perMile, 3222.05);
  assert.equal(view.pay?.paidVia, "Zelle");
  assert.equal(view.pay?.adjustments[0]?.description, "advance deduction");
  assert.equal(view.pay?.adjustments[0]?.date, "2026-12-03");
  assert.equal(view.pay?.totalPay, (view.pay?.taxableIncome ?? 0) + (view.pay?.reimburse ?? 0) + (view.pay?.adjustmentTotal ?? 0));
  assert.equal(view.receipts[0]?.amount, 40.5);
  assert.equal(driverTripSummary(paid).totalPay, view.pay?.totalPay);
  const cleared = driverView(trip({ paidOn: null, paidVia: null }));
  assert.equal(cleared.pay, null);
  assert.equal(cleared.payStatus, "submitted");
});

test("an open trip is not a pay view", () => {
  const view = driverView(trip({ status: "open", endDate: null, endOdometer: null }));
  assert.equal(view.payStatus, "open");
  assert.equal(view.pay, null);
  assert.equal(driverTripSummary(trip({ status: "open", endDate: null, endOdometer: null })).totalPay, null);
});
