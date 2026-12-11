import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { chooseStartMiles, truckListSql } from "./truck-miles";

const truck512 = "11111111-1111-4111-8111-111111111512";
const truck600 = "22222222-2222-4222-8222-222222222600";
const truck700 = "33333333-3333-4333-8333-333333333700";
const truck800 = "44444444-4444-4444-8444-444444444800";
const truck801 = "55555555-5555-4555-8555-555555555801";
const truck802 = "66666666-6666-4666-8666-666666666802";
const begashaw = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const other = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";

test("lastEndMiles is the newest closed ending odometer on that truck", async () => {
  const db = new PGlite();
  await db.exec(`
    create table trucks (
      id uuid primary key,
      number text not null,
      active boolean not null default true
    );
    create table trips (
      id uuid primary key,
      driver_id uuid not null,
      truck_id uuid not null references trucks (id),
      status text not null,
      end_date date,
      end_odometer integer,
      closed_at timestamptz,
      created_at timestamptz not null default now()
    );
  `);
  await db.exec(`
    insert into trucks (id, number) values
      ('${truck512}', '512'),
      ('${truck600}', '600'),
      ('${truck700}', '700'),
      ('${truck800}', '800'),
      ('${truck801}', '801'),
      ('${truck802}', '802');
    insert into trips (id, driver_id, truck_id, status, end_date, end_odometer, closed_at, created_at) values
      ('10000000-0000-4000-8000-000000000001', '${begashaw}', '${truck512}', 'closed', '2026-01-02', 500000, '2026-01-02T18:00:00Z', '2026-01-02T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000002', '${other}', '${truck512}', 'closed', '2026-06-01', 596184, '2026-06-01T18:00:00Z', '2026-06-01T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000003', '${begashaw}', '${truck512}', 'open', '2026-12-01', 700000, null, '2026-12-01T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000004', '${other}', '${truck512}', 'closed', '2026-12-02', null, '2026-12-02T18:00:00Z', '2026-12-02T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000005', '${begashaw}', '${truck600}', 'closed', '2026-03-01', null, '2026-03-01T18:00:00Z', '2026-03-01T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000006', '${other}', '${truck800}', 'closed', '2026-02-01', 100, null, '2026-02-01T12:00:00Z'),
      ('10000000-0000-4000-8000-000000000007', '${begashaw}', '${truck800}', 'closed', '2026-04-01', 200, null, '2026-02-01T12:00:00Z'),
      ('10000000-0000-4000-8000-000000000008', '${other}', '${truck801}', 'closed', '2026-01-01', 10, '2026-01-01T18:00:00Z', '2026-01-01T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000009', '${begashaw}', '${truck801}', 'closed', '2026-12-01', 99, null, '2026-12-01T18:00:00Z'),
      ('10000000-0000-4000-8000-000000000010', '${other}', '${truck802}', 'closed', '2026-05-01', 7, '2026-05-01T18:00:00Z', '2026-05-01T12:00:00Z'),
      ('10000000-0000-4000-8000-000000000011', '${begashaw}', '${truck802}', 'closed', '2026-05-01', 42, '2026-05-01T18:00:00Z', '2026-05-01T15:00:00Z');
  `);
  const rows = (await db.query<{ number: string; last_end_miles: string | null }>(truckListSql(false))).rows;
  const miles = Object.fromEntries(rows.map((row) => [row.number, row.last_end_miles == null ? null : Number(row.last_end_miles)]));
  assert.equal(miles["512"], 596184);
  assert.equal(miles["600"], null);
  assert.equal(miles["700"], null);
  assert.equal(miles["800"], 200);
  assert.equal(miles["801"], 10);
  assert.equal(miles["802"], 42);
  await db.close();
});

test("starting miles follow the selected truck until someone types their own", () => {
  const first = chooseStartMiles({ current: "", autoFilled: "", lastEndMiles: 596184 });
  assert.equal(first.miles, "596,184");
  assert.equal(first.fromLastTrip, true);

  const switched = chooseStartMiles({ current: first.miles, autoFilled: first.autoFilled, lastEndMiles: 1000 });
  assert.equal(switched.miles, "1,000");

  const cleared = chooseStartMiles({ current: switched.miles, autoFilled: switched.autoFilled, lastEndMiles: null });
  assert.equal(cleared.miles, "");
  assert.equal(cleared.fromLastTrip, false);

  const kept = chooseStartMiles({ current: "590000", autoFilled: "596,184", lastEndMiles: 1000 });
  assert.equal(kept.miles, "590000");
  assert.equal(kept.fromLastTrip, false);

  const again = chooseStartMiles({ current: "", autoFilled: kept.autoFilled, lastEndMiles: 596184 });
  assert.equal(again.miles, "596,184");
  assert.equal(again.fromLastTrip, true);
});
