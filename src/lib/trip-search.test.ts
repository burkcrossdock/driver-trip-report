import assert from "node:assert/strict";
import { test } from "node:test";
import { listOffset, splitOfficeTrips, summarizeTrips, tripSearchSql } from "./trip-search";
import type { TripView } from "./types";

test("a name search matches any part of the driver name", () => {
  const search = tripSearchSql("  Ramirez ");
  assert.ok(search);
  assert.equal(search.sql, "(lower(d.name) like lower(?) escape '\\' or lower(coalesce(cd.name, '')) like lower(?) escape '\\')");
  assert.deepEqual(search.params, ["%Ramirez%", "%Ramirez%"]);
  const both = tripSearchSql("juan ramirez");
  assert.ok(both?.sql.includes(" and "));
  assert.deepEqual(both?.params, ["%juan%", "%juan%", "%ramirez%", "%ramirez%"]);
});

test("digits search a truck number as well as a name", () => {
  const search = tripSearchSql("518");
  assert.equal(
    search?.sql,
    "(tr.number like ? escape '\\' or lower(d.name) like lower(?) escape '\\' or lower(coalesce(cd.name, '')) like lower(?) escape '\\')",
  );
  assert.deepEqual(search?.params, ["%518%", "%518%", "%518%"]);
});

test("blank search does not filter", () => {
  assert.equal(tripSearchSql("   "), null);
});

test("the office list offset is a whole page start", () => {
  assert.equal(listOffset(""), 0);
  assert.equal(listOffset("20"), 20);
  assert.equal(listOffset("20.5"), 0);
  assert.equal(listOffset("-4"), 0);
});

test("a one-driver list summarizes miles, pay, and paid trips", () => {
  const trip = (paid: boolean, milesEnd: number): TripView => ({
    id: paid ? "a" : "b",
    status: "closed",
    driverId: "driver-1",
    driverName: "Juan Ochoa Ramirez",
    driverCurrentRate: 0.65,
    payRate: 0.65,
    truckId: "truck-1",
    truckNumber: "518",
    startDate: "2026-11-28",
    startOdometer: 1000,
    startPhotoId: null,
    endDate: "2026-12-04",
    endOdometer: milesEnd,
    endPhotoId: null,
    notes: "",
    tips: 0,
    paidStopCountOverride: null,
    stopPayOverride: null,
    reimburseOverride: null,
    paidOn: paid ? "2026-12-05" : null,
    paidVia: paid ? "Zelle" : null,
    closedAt: "2026-12-04T18:00:00Z",
    isTeam: false,
    coDriverId: null,
    coDriverName: null,
    teamPayMode: null,
    teamPayRecipientId: null,
    teamPayRecipientName: null,
    stops: [],
    receipts: [],
    adjustments: [],
    audit: [],
  });
  const summary = summarizeTrips([trip(true, 1100), trip(false, 1200)]);
  assert.equal(summary.count, 2);
  assert.equal(summary.miles, 300);
  assert.equal(summary.pay, 195);
  assert.equal(summary.paid, 1);
  assert.equal(summary.unpaid, 1);
});

test("closed unpaid trips stay separate from closed paid trips", () => {
  const sections = splitOfficeTrips([
    { id: "open", status: "open", paidOn: null },
    { id: "waiting", status: "closed", paidOn: null },
    { id: "paid", status: "closed", paidOn: "2026-12-18" },
    { id: "also-waiting", status: "closed", paidOn: null },
  ]);
  assert.deepEqual(sections.open.map((trip) => trip.id), ["open"]);
  assert.deepEqual(sections.closedUnpaid.map((trip) => trip.id), ["waiting", "also-waiting"]);
  assert.deepEqual(sections.closedPaid.map((trip) => trip.id), ["paid"]);
});
