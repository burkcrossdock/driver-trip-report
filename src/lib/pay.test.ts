import assert from "node:assert/strict";
import { test } from "node:test";
import { SHEET_COLUMNS } from "./constants";
import { todayInLosAngeles } from "./dates";
import { adjustmentNotes, calculateStopPay, settlement, sheetRecord, toCsv } from "./pay";
import { parseAdjustmentAmount } from "./validate";

const example = [
  { state: "CA", stopType: "pickup" as const, position: 1 },
  { state: "CA", stopType: "delivery" as const, position: 2 },
  { state: "CA", stopType: "delivery" as const, position: 3 },
  { state: "TX", stopType: "pickup" as const, position: 4 },
  { state: "TX", stopType: "pickup" as const, position: 5 },
  { state: "TX", stopType: "delivery" as const, position: 6 },
  { state: "TX", stopType: "delivery" as const, position: 7 },
];

test("CA 1 pickup + 2 deliveries and TX 2 pickups + 2 deliveries is 3 paid stops, $75", () => {
  const result = calculateStopPay(example);
  assert.equal(result.paidStops, 3);
  assert.equal(result.freeStops, 4);
  assert.equal(result.stopPay, 75);
  assert.deepEqual(
    result.stopResults.map((stop) => stop.paid),
    [false, false, true, false, true, false, true],
  );
});

test("the first pickup and first delivery on each side are free", () => {
  const result = calculateStopPay([
    { state: "CA", stopType: "pickup", position: 1 },
    { state: "CA", stopType: "delivery", position: 2 },
    { state: "TX", stopType: "pickup", position: 3 },
    { state: "TX", stopType: "delivery", position: 4 },
  ]);
  assert.equal(result.paidStops, 0);
  assert.equal(result.stopPay, 0);
});

test("each state stretch, including states other than California and Texas, gets one free pickup and one free delivery", () => {
  const result = calculateStopPay([
    ...example,
    { state: "AZ", stopType: "pickup", position: 8 },
    { state: "AZ", stopType: "pickup", position: 9 },
    { state: "NM", stopType: "delivery", position: 10 },
  ]);
  assert.equal(result.paidStops, 4);
  assert.equal(result.stopPay, 100);
  assert.equal(result.stopResults[7]?.paid, false);
  assert.equal(result.stopResults[8]?.paid, true);
  assert.equal(result.stopResults[9]?.paid, false);
});

const juanStops = [
  { state: "TX", stopType: "delivery" as const, position: 1 },
  { state: "TX", stopType: "delivery" as const, position: 2 },
  { state: "TX", stopType: "pickup" as const, position: 3 },
  { state: "CA", stopType: "delivery" as const, position: 4 },
  { state: "CA", stopType: "pickup" as const, position: 5 },
  { state: "CA", stopType: "delivery" as const, position: 6 },
  { state: "CA", stopType: "pickup" as const, position: 7 },
  { state: "CA", stopType: "delivery" as const, position: 8 },
  { state: "TX", stopType: "delivery" as const, position: 9 },
  { state: "TX", stopType: "delivery" as const, position: 10 },
  { state: "TX", stopType: "pickup" as const, position: 11 },
];

test("parking and a repair shop do not use a free stop or change the state stretch", () => {
  const parked = calculateStopPay([
    { state: "CA", stopType: "pickup", position: 1 },
    { state: "TX", stopType: "parking", position: 2 },
    { state: "TX", stopType: "delivery", position: 3 },
  ]);
  assert.equal(parked.paidStops, 0);
  assert.equal(parked.freeStops, 2);
  assert.equal(parked.stopPay, 0);
  assert.equal(parked.stopResults[1]?.nonPaying, true);
  assert.equal(parked.stopResults[1]?.reason, "Parking — no pay");
  assert.equal(parked.stopResults[2]?.reason, "First Texas delivery is free");

  const stillInTexas = calculateStopPay([
    { state: "TX", stopType: "delivery", position: 1 },
    { state: "TX", stopType: "repair_shop", position: 2 },
    { state: "TX", stopType: "delivery", position: 3 },
  ]);
  assert.equal(stillInTexas.stopResults[0]?.reason, "First Texas delivery is free");
  assert.equal(stillInTexas.stopResults[1]?.reason, "Repair Shop — no pay");
  assert.equal(stillInTexas.stopResults[2]?.reason, "Extra Texas delivery");
  assert.equal(stillInTexas.paidStops, 1);
  assert.equal(stillInTexas.stopPay, 25);
});

test("re-entering a state starts a new free pickup and free delivery", () => {
  const result = calculateStopPay(juanStops);
  assert.equal(result.paidStops, 5);
  assert.equal(result.stopPay, 125);
  assert.deepEqual(
    result.stopResults.map((stop) => stop.paid),
    [false, true, false, false, false, true, true, true, false, true, false],
  );
  assert.equal(result.stopResults[1]?.reason, "Extra Texas delivery");
  assert.equal(result.stopResults[8]?.reason, "First Texas delivery is free");
  assert.ok(result.lines.some((line) => line.startsWith("Texas stretch 1:")));
  assert.ok(result.lines.some((line) => line.startsWith("Texas stretch 2:")));
});

test("Juan's 4,957 miles at $0.65 plus five paid stops is $3,347.05", () => {
  const pay = settlement({
    startDate: "2026-11-28",
    endDate: "2026-12-04",
    startOdometer: 227415,
    endOdometer: 232372,
    payRate: 0.65,
    stops: juanStops,
    receiptAmounts: [],
    tips: 0,
    paidStopCountOverride: null,
    stopPayOverride: null,
    reimburseOverride: null,
  });
  assert.equal(pay.totalMiles, 4957);
  assert.equal(pay.perMile, 3222.05);
  assert.equal(pay.stopPay, 125);
  assert.equal(pay.taxableIncome, 3347.05);
  assert.equal(pay.totalPay, 3347.05);
  const withDeduction = settlement({
    startDate: "2026-11-28",
    endDate: "2026-12-04",
    startOdometer: 227415,
    endOdometer: 232372,
    payRate: 0.65,
    stops: juanStops,
    receiptAmounts: [],
    tips: 0,
    paidStopCountOverride: null,
    stopPayOverride: null,
    reimburseOverride: null,
    adjustments: [{ description: "advance deduction", amount: -50 }],
  });
  assert.equal(withDeduction.adjustmentTotal, -50);
  assert.equal(withDeduction.totalPay, 3297.05);
  assert.equal(sheetRecord({
    startDate: "2026-11-28",
    endDate: "2026-12-04",
    driverName: "Sample Driver",
    startOdometer: 227415,
    endOdometer: 232372,
    payRate: 0.65,
    paidOn: null,
    paidVia: null,
    adjustments: [
      { description: "advance", amount: -400, date: "2026-12-03" },
      { description: "advance", amount: -500, date: "2026-12-07" },
    ],
  }, withDeduction).ADJUSTMENTS, "-50.00");
  assert.equal(
    adjustmentNotes([
      { description: "advance", amount: -400, date: "2026-12-03" },
      { description: "advance", amount: -500, date: "2026-12-07" },
    ]),
    "12/3 advance -$400; 12/7 advance -$500",
  );
});

test("full state names and lowercase codes count toward that side", () => {
  const result = calculateStopPay([
    { state: "California", stopType: "pickup", position: 1 },
    { state: "ca", stopType: "pickup", position: 2 },
    { state: "Texas", stopType: "delivery", position: 3 },
  ]);
  assert.equal(result.paidStops, 1);
  assert.equal(result.stopResults[1]?.paid, true);
  assert.equal(result.stopResults[2]?.paid, false);
});

test("free stops follow trip order, not the order the list was typed", () => {
  const result = calculateStopPay([
    { state: "CA", stopType: "delivery", position: 2 },
    { state: "CA", stopType: "pickup", position: 1 },
    { state: "CA", stopType: "delivery", position: 3 },
  ]);
  assert.equal(result.paidStops, 1);
  assert.equal(result.stopResults[0]?.paid, false);
  assert.equal(result.stopResults[2]?.paid, true);
});

test("settlement multiplies miles by the rate and adds stop pay and receipts", () => {
  const pay = settlement({
    startDate: "2026-12-01",
    endDate: "2026-12-03",
    startOdometer: 100000,
    endOdometer: 101000,
    payRate: 0.65,
    stops: example,
    receiptAmounts: [10, 30.5, null],
    tips: 20,
    paidStopCountOverride: null,
    stopPayOverride: null,
    reimburseOverride: null,
  });
  assert.equal(pay.days, 3);
  assert.equal(pay.totalMiles, 1000);
  assert.equal(pay.perMile, 650);
  assert.equal(pay.stopPay, 75);
  assert.equal(pay.reimburse, 40.5);
  assert.equal(pay.tips, 20);
  assert.equal(pay.taxableIncome, 745);
  assert.equal(pay.totalPay, 785.5);
});

test("a stop-count override replaces the calculated count, and a dollar override wins", () => {
  const base = {
    startDate: "2026-12-01",
    endDate: "2026-12-01",
    startOdometer: 10,
    endOdometer: 10,
    payRate: 0.65,
    stops: example,
    receiptAmounts: [5],
    tips: 0,
    reimburseOverride: null,
  };
  const counted = settlement({ ...base, paidStopCountOverride: 1, stopPayOverride: null });
  assert.equal(counted.paidStopsUsed, 1);
  assert.equal(counted.stopPay, 25);
  assert.equal(counted.days, 1);
  const dollars = settlement({ ...base, paidStopCountOverride: 1, stopPayOverride: 40 });
  assert.equal(dollars.stopPay, 40);
  assert.equal(dollars.usingStopPayOverride, true);
});

test("ending miles below the start are rejected", () => {
  assert.throws(
    () =>
      settlement({
        startDate: "2026-12-01",
        endDate: "2026-12-02",
        startOdometer: 500,
        endOdometer: 499,
        payRate: 0.65,
        stops: [],
        receiptAmounts: [],
        tips: 0,
        paidStopCountOverride: null,
        stopPayOverride: null,
        reimburseOverride: null,
      }),
    /Ending miles/,
  );
});

test("adjustment amounts accept a dollar sign and commas", () => {
  assert.equal(parseAdjustmentAmount("-$400"), -400);
  assert.equal(parseAdjustmentAmount("-1,200"), -1200);
  assert.equal(parseAdjustmentAmount("-$1,200.50"), -1200.5);
});

test("the adjustment date defaults from Pacific time", () => {
  assert.equal(todayInLosAngeles(new Date("2026-12-11T07:30:00Z")), "2026-12-10");
  assert.equal(todayInLosAngeles(new Date("2026-12-11T08:30:00Z")), "2026-12-11");
});

test("csv columns match the office sheet and the example stop pay is 75.00", () => {
  const pay = settlement({
    startDate: "2026-12-01",
    endDate: "2026-12-03",
    startOdometer: 1000,
    endOdometer: 1500,
    payRate: 0.65,
    stops: example,
    receiptAmounts: [],
    tips: 0,
    paidStopCountOverride: null,
    stopPayOverride: null,
    reimburseOverride: null,
  });
  const row = sheetRecord(
    {
      startDate: "2026-12-01",
      endDate: "2026-12-03",
      driverName: "Sample Driver",
      startOdometer: 1000,
      endOdometer: 1500,
      payRate: 0.65,
      paidOn: "2026-12-05",
      paidVia: "Zelle",
    },
    pay,
  );
  assert.deepEqual(Object.keys(row), [...SHEET_COLUMNS]);
  assert.equal(row["STOP PAY"], "75.00");
  assert.equal(row["PER MILE $"], "325.00");
  assert.equal(row["TOTAL MILES"], 500);
  assert.equal(row["PAID VIA"], "Zelle");
  const csv = toCsv([row]);
  assert.ok(csv.includes(SHEET_COLUMNS.join(",")));
  assert.ok(csv.includes("Sample Driver"));
});
