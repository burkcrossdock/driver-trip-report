import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { officeOnlyStatus } from "./auth";
import { removeTrip } from "./delete-trip";
import type { Sql } from "./db";
import { truckListSql } from "./truck-miles";

const truck = "11111111-1111-4111-8111-111111111522";
const dyan = "22222222-2222-4222-8222-222222222001";
const rena = "33333333-3333-4333-8333-333333333002";
const mistake = "44444444-4444-4444-8444-444444444444";
const earlier = "55555555-5555-4555-8555-555555555555";

async function database() {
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
      created_at timestamptz not null default now(),
      is_team boolean not null default false,
      co_driver_id uuid
    );
    create table stops (
      id uuid primary key,
      trip_id uuid not null references trips (id) on delete cascade
    );
    create table photos (
      id uuid primary key,
      trip_id uuid not null references trips (id) on delete cascade
    );
    create table receipts (
      id uuid primary key,
      trip_id uuid not null references trips (id) on delete cascade,
      photo_id uuid references photos (id)
    );
    create table adjustments (
      id uuid primary key,
      trip_id uuid not null references trips (id) on delete cascade,
      driver_id uuid
    );
    create table audit_log (
      id uuid primary key,
      trip_id uuid not null references trips (id) on delete cascade
    );
  `);
  await db.exec(`
    insert into trucks (id, number) values ('${truck}', '522');
    insert into trips (id, driver_id, truck_id, status, end_date, end_odometer, closed_at, created_at, is_team, co_driver_id) values
      ('${earlier}', '${dyan}', '${truck}', 'closed', '2026-12-01', 1000, '2026-12-01T18:00:00Z', '2026-12-01T18:00:00Z', false, null),
      ('${mistake}', '${dyan}', '${truck}', 'closed', '2026-12-16', 596184, '2026-12-16T18:00:00Z', '2026-12-16T18:00:00Z', true, '${rena}');
    insert into stops (id, trip_id) values
      ('10000000-0000-4000-8000-000000000001', '${earlier}'),
      ('10000000-0000-4000-8000-000000000002', '${mistake}');
    insert into photos (id, trip_id) values ('10000000-0000-4000-8000-000000000003', '${mistake}');
    insert into receipts (id, trip_id, photo_id) values ('10000000-0000-4000-8000-000000000004', '${mistake}', '10000000-0000-4000-8000-000000000003');
    insert into adjustments (id, trip_id, driver_id) values ('10000000-0000-4000-8000-000000000005', '${mistake}', '${dyan}');
    insert into audit_log (id, trip_id) values ('10000000-0000-4000-8000-000000000006', '${mistake}');
  `);
  return db;
}

function queryOf(tx: { query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }): Sql {
  return (async (text, params = []) => (await tx.query(text, params)).rows) as Sql;
}

test("office delete removes the trip and its child rows, and the closed-trip feed forgets it", async () => {
  const db = await database();
  const removed = await db.transaction(async (tx) => removeTrip(queryOf(tx), mistake));
  assert.equal(removed, true);
  assert.equal(await db.transaction(async (tx) => removeTrip(queryOf(tx), mistake)), false);

  const counts = (await db.query<{ trips: number; stops: number; photos: number; receipts: number; adjustments: number; audits: number }>(`
    select
      (select count(*) from trips)::int as trips,
      (select count(*) from stops)::int as stops,
      (select count(*) from photos)::int as photos,
      (select count(*) from receipts)::int as receipts,
      (select count(*) from adjustments)::int as adjustments,
      (select count(*) from audit_log)::int as audits
  `)).rows[0];
  assert.equal(counts?.trips, 1);
  assert.equal(counts?.stops, 1);
  assert.equal(counts?.photos, 0);
  assert.equal(counts?.receipts, 0);
  assert.equal(counts?.adjustments, 0);
  assert.equal(counts?.audits, 0);

  const feed = (await db.query<{ id: string }>(
    `select id::text as id from trips where status = 'closed' and end_odometer is not null`,
  )).rows.map((row) => row.id);
  assert.deepEqual(feed, [earlier]);

  const miles = (await db.query<{ last_end_miles: string | null }>(truckListSql(false))).rows[0]?.last_end_miles;
  assert.equal(Number(miles), 1000);
  await db.close();
});

test("a driver cannot delete a trip", () => {
  assert.equal(officeOnlyStatus(null), 401);
  assert.equal(officeOnlyStatus({ role: "driver" }), 401);
  assert.equal(officeOnlyStatus({ role: "admin" }), null);
});
