import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { signTripBody, tripClosedPayload } from "./webhook";
import type { TripView } from "./types";

test("the signature is HMAC-SHA256 of timestamp dot raw body", () => {
  const rawBody = JSON.stringify({ event: "trip.closed", tripId: "abc" });
  const header = signTripBody(rawBody, "test-secret", 1_700_000_000);
  const expected = createHmac("sha256", "test-secret").update(`1700000000.${rawBody}`).digest("hex");
  assert.equal(header, `t=1700000000,v1=${expected}`);
});

test("a closed trip payload uses the settlement totals and the office url", () => {
  const trip: TripView = {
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
    tips: 0,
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
      { id: "1", position: 1, occurredLocal: "2026-11-28T08:00", city: "Farmers Branch", state: "TX", stopType: "delivery", payOverride: null },
      { id: "2", position: 2, occurredLocal: "2026-11-28T10:00", city: "Arlington", state: "TX", stopType: "delivery", payOverride: null },
    ],
    receipts: [],
    adjustments: [{ id: "a", description: "advance deduction", amount: -50, adjustmentDate: null, createdOn: "2026-12-04", driverId: null }],
    audit: [],
  };
  const payload = tripClosedPayload(trip);
  assert.ok(payload);
  assert.equal(payload.event, "trip.closed");
  assert.equal(payload.miles, 4957);
  assert.equal(payload.mileagePay, 3222.05);
  assert.equal(payload.stopPay, 25);
  assert.equal(payload.adjustmentsTotal, -50);
  assert.equal(payload.adjustments[0]?.date, "2026-12-04");
  assert.equal(payload.total, 3197.05);
  assert.equal(payload.paidStopCount, 1);
  assert.equal(payload.stopCount, 2);
  assert.deepEqual(
    payload.stops.map((stop) => stop.payLabel),
    ["Free", "$25"],
  );
  assert.deepEqual(payload.stops.map((stop) => stop.isPayOverride), [false, false]);
  assert.equal(payload.officeUrl, "https://drivers.rdrunnerusa.com/admin/trips/11111111-1111-4111-8111-111111111111");
  const raw = JSON.stringify(payload);
  assert.equal(raw, JSON.stringify(JSON.parse(raw)));
});
