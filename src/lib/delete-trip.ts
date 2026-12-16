import type { Sql } from "./db";

/**
 * Hard-delete one trip and every row that belongs to it.
 * Does not send the trip-closed webhook. Returns false when the trip is already gone.
 */
export async function removeTrip(query: Sql, tripId: string): Promise<boolean> {
  const existing = await query<{ id: string }>(`select id::text as id from trips where id = $1 for update`, [tripId]);
  if (existing.length === 0) return false;
  await query(`update receipts set photo_id = null where trip_id = $1`, [tripId]);
  await query(`delete from receipts where trip_id = $1`, [tripId]);
  await query(`delete from photos where trip_id = $1`, [tripId]);
  await query(`delete from stops where trip_id = $1`, [tripId]);
  await query(`delete from adjustments where trip_id = $1`, [tripId]);
  await query(`delete from audit_log where trip_id = $1`, [tripId]);
  const deleted = await query<{ id: string }>(`delete from trips where id = $1 returning id::text as id`, [tripId]);
  return deleted.length === 1;
}
