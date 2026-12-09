import { sql } from "../src/lib/db";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
if (databaseUrl) {
  console.error("seed:demo refuses to run when DATABASE_URL is set, so it cannot touch the live database.");
  process.exit(1);
}

const tripId = "11111111-1111-4111-8111-111111111111";
const driverId = "6be08d8a-3ccb-4d12-a5d5-d81544b94699";
const truckId = "6e37cab1-a2c5-407a-b7bf-065f217f20b3";

const stops = [
  ["CA", "pickup", "2026-12-01 08:00", "Fontana"],
  ["CA", "delivery", "2026-12-01 11:00", "Miraloma"],
  ["CA", "delivery", "2026-12-01 15:00", "Fontana"],
  ["TX", "pickup", "2026-12-02 09:00", "Farmers Branch"],
  ["TX", "pickup", "2026-12-02 12:00", "Farmers Branch"],
  ["TX", "delivery", "2026-12-02 16:00", "Dallas"],
  ["TX", "delivery", "2026-12-03 10:00", "Farmers Branch"],
];

try {
  const existing = await sql<{ id: string }>("select id::text as id from trips where id = $1", [tripId]);
  if (existing.length > 0) {
    console.log("seed:demo already applied");
    process.exit(0);
  }
  await sql(
    `insert into trips (
       id, driver_id, truck_id, status, start_date, start_odometer, end_date, end_odometer,
       pay_rate, notes, closed_at
     ) values (
       $1, $2, $3, 'closed', '2026-12-01', 100000, '2026-12-03', 101000,
       0.65, 'Sample trip from npm run seed:demo. Not a real trip.', now()
     )`,
    [tripId, driverId, truckId],
  );
  for (let index = 0; index < stops.length; index += 1) {
    const [state, stopType, when, city] = stops[index];
    await sql(
      `insert into stops (id, trip_id, position, occurred_at, city, state, stop_type)
       values ($1, $2, $3, $4::timestamp, $5, $6, $7)`,
      [crypto.randomUUID(), tripId, index + 1, when, city, state, stopType],
    );
  }
  console.log("seed:demo added one closed sample trip for Bosh on truck 506. Stop pay is $75.");
} catch (error) {
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(message.includes("lock") || message.includes("busy")
    ? "Stop the dev server first. It is using the local database."
    : "seed:demo failed");
  process.exit(1);
}
