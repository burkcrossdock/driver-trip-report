import { sql, withTransaction, type Sql } from "./db";
import { removeTrip } from "./delete-trip";
import { paidMarkError } from "./paid-mark";
import { createTrip, rethrowDb } from "./data";
import { HttpError } from "./http";
import type { StopKind } from "./pay";
import { MAX_RECEIPTS, MAX_STOPS } from "./constants";

export type OfficeActor = { role: "admin" | "driver"; label: string };

type TripLock = { status: string; paid_on: string | null; paid_via: string | null; end_photo_id: string | null };

async function lockTrip(query: Sql, tripId: string, confirmPaid: boolean): Promise<TripLock> {
  const rows = await query<TripLock>(
    `select status, paid_on::text as paid_on, paid_via, end_photo_id::text as end_photo_id
     from trips where id = $1 for update`,
    [tripId],
  );
  const row = rows[0];
  if (!row) throw new HttpError(404, "Trip not found.");
  if (row.paid_on && !confirmPaid) {
    throw new HttpError(409, "This trip is marked paid. Confirm the change, or clear the paid mark first.");
  }
  return row;
}

async function writeAudit(query: Sql, tripId: string, actor: OfficeActor, summary: string) {
  await query(
    `insert into audit_log (id, trip_id, actor, actor_label, summary) values ($1, $2, $3, $4, $5)`,
    [crypto.randomUUID(), tripId, actor.role, actor.label.slice(0, 80), summary.slice(0, 500)],
  );
}

export async function recordAudit(tripId: string, actor: OfficeActor, summary: string) {
  await sql(
    `insert into audit_log (id, trip_id, actor, actor_label, summary) values ($1, $2, $3, $4, $5)`,
    [crypto.randomUUID(), tripId, actor.role, actor.label.slice(0, 80), summary.slice(0, 500)],
  );
}

export async function officeUpdateFields(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  input: {
    driverId: string;
    truckId: string;
    startDate: string;
    endDate: string | null;
    startOdometer: number;
    endOdometer: number | null;
    payRate: number;
    tips: number;
    paidStopCountOverride: number | null;
    stopPayOverride: number | null;
    reimburseOverride: number | null;
    notes: string;
    paidOn: string | null;
    paidVia: "ACH" | "Zelle" | null;
    isTeam: boolean;
    coDriverId: string | null;
    teamPayMode: "split" | "single" | null;
    teamPayRecipientId: string | null;
  },
) {
  if (input.endOdometer != null && input.endOdometer < input.startOdometer) {
    throw new HttpError(400, "Ending miles can't be less than starting miles.");
  }
  if (input.endDate && input.endDate < input.startDate) {
    throw new HttpError(400, "End date can't be before the start date.");
  }
  try {
    await withTransaction(async (query) => {
      const locked = await lockTrip(query, tripId, confirmPaid);
      const markError = paidMarkError({
        status: locked.status,
        existingPaidOn: locked.paid_on,
        existingPaidVia: locked.paid_via,
        paidOn: input.paidOn,
        paidVia: input.paidVia,
      });
      if (markError) throw new HttpError(400, markError);
      const rows = await query(
        `update trips set
           driver_id = $2, truck_id = $3, start_date = $4::date, end_date = $5::date,
           start_odometer = $6, end_odometer = $7, pay_rate = $8, tips = $9,
           paid_stop_count_override = $10, stop_pay_override = $11, reimburse_override = $12,
           notes = $13, paid_on = $14::date, paid_via = $15,
           is_team = $16, co_driver_id = $17, team_pay_mode = $18, team_pay_recipient_id = $19
         where id = $1
         returning id::text`,
        [
          tripId,
          input.driverId,
          input.truckId,
          input.startDate,
          input.endDate,
          input.startOdometer,
          input.endOdometer,
          input.payRate,
          input.tips,
          input.paidStopCountOverride,
          input.stopPayOverride,
          input.reimburseOverride,
          input.notes,
          input.paidOn,
          input.paidVia,
          input.isTeam,
          input.coDriverId,
          input.teamPayMode,
          input.teamPayRecipientId,
        ],
      );
      if (rows.length === 0) throw new HttpError(404, "Trip not found.");
      const paidNote = input.paidOn ? `Marked paid ${input.paidOn} via ${input.paidVia}.` : "Cleared the paid mark.";
      await writeAudit(query, tripId, actor, `Updated trip fields. ${input.paidOn ? paidNote : "Not marked paid."}`);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    rethrowDb(error);
  }
}

export async function officeCreateTrip(
  actor: OfficeActor,
  input: {
    driverId: string;
    truckId: string;
    startDate: string;
    startOdometer: number;
    payRate: number;
    startPhoto: Buffer | null;
    isTeam?: boolean;
    coDriverId?: string | null;
    teamPayMode?: "split" | "single" | null;
    teamPayRecipientId?: string | null;
  },
) {
  const id = await createTrip({ ...input, driverId: input.driverId });
  await recordAudit(id, actor, "Created this trip from the office.");
  return id;
}

export async function officeAddStops(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  stops: { occurredLocal: string; city: string; state: string; stopType: StopKind }[],
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const countRows = await query<{ n: number }>(`select count(*)::int as n from stops where trip_id = $1`, [tripId]);
    const count = Number(countRows[0]?.n ?? 0);
    if (count + stops.length > MAX_STOPS) throw new HttpError(400, `A trip can have up to ${MAX_STOPS} stops.`);
    const maxRows = await query<{ m: number }>(
      `select coalesce(max(position), 0)::int as m from stops where trip_id = $1`,
      [tripId],
    );
    let position = Number(maxRows[0]?.m ?? 0);
    for (const stop of stops) {
      position += 1;
      await query(
        `insert into stops (id, trip_id, position, occurred_at, city, state, stop_type)
         values ($1, $2, $3, $4::timestamp, $5, $6, $7)`,
        [crypto.randomUUID(), tripId, position, stop.occurredLocal.replace("T", " "), stop.city, stop.state, stop.stopType],
      );
    }
    await writeAudit(query, tripId, actor, `Added ${stops.map((stop) => `${stop.city}, ${stop.state} ${stop.stopType}`).join("; ")}.`);
  });
}

export async function officeUpdateStop(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  stopId: string,
  stop: { occurredLocal: string; city: string; state: string; stopType: StopKind; payOverride: number | null },
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const rows = await query(
      `update stops set occurred_at = $3::timestamp, city = $4, state = $5, stop_type = $6, pay_override = $7
       where id = $1 and trip_id = $2 returning id::text`,
      [stopId, tripId, stop.occurredLocal.replace("T", " "), stop.city, stop.state, stop.stopType, stop.payOverride ?? null],
    );
    if (rows.length === 0) throw new HttpError(404, "That stop is not on this trip.");
    await writeAudit(query, tripId, actor, `Edited stop: ${stop.city}, ${stop.state} ${stop.stopType}.`);
  });
}

export async function officeSetStopPay(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  stopId: string,
  payOverride: number | null,
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const rows = await query(
      `update stops set pay_override = $3 where id = $1 and trip_id = $2 returning id::text`,
      [stopId, tripId, payOverride],
    );
    if (rows.length === 0) throw new HttpError(404, "That stop is not on this trip.");
    await writeAudit(
      query,
      tripId,
      actor,
      payOverride == null ? "Cleared custom stop pay." : `Set custom stop pay to ${payOverride}.`,
    );
  });
}

export async function officeDeleteStop(tripId: string, actor: OfficeActor, confirmPaid: boolean, stopId: string) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const removed = await query<{ city: string }>(
      `delete from stops where id = $1 and trip_id = $2 returning city`,
      [stopId, tripId],
    );
    if (removed.length === 0) throw new HttpError(404, "That stop is not on this trip.");
    const left = await query<{ id: string }>(
      `select id::text as id from stops where trip_id = $1 order by position, created_at`,
      [tripId],
    );
    for (let index = 0; index < left.length; index += 1) {
      await query(`update stops set position = $1 where id = $2`, [index + 1, left[index]?.id]);
    }
    await writeAudit(query, tripId, actor, `Deleted stop ${removed[0]?.city ?? ""}.`);
  });
}

export async function officeReorderStops(tripId: string, actor: OfficeActor, confirmPaid: boolean, orderedIds: string[]) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const rows = await query<{ id: string }>(`select id::text as id from stops where trip_id = $1`, [tripId]);
    const existing = rows.map((row) => row.id);
    if (orderedIds.length !== existing.length || existing.some((id) => !orderedIds.includes(id))) {
      throw new HttpError(400, "The stop list changed. Reload and try again.");
    }
    for (let index = 0; index < orderedIds.length; index += 1) {
      await query(`update stops set position = $1 where id = $2 and trip_id = $3`, [index + 1, orderedIds[index], tripId]);
    }
    await writeAudit(query, tripId, actor, "Reordered the stops.");
  });
}

export async function officeSetPhoto(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  kind: "start_odometer" | "end_odometer",
  bytes: Buffer,
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const column = kind === "start_odometer" ? "start_photo_id" : "end_photo_id";
    const current = await query<{ id: string | null }>(
      `select ${column}::text as id from trips where id = $1`,
      [tripId],
    );
    const existing = current[0]?.id;
    if (existing) {
      await query(`update photos set bytes = $2, content_type = 'image/jpeg' where id = $1`, [existing, bytes]);
    } else {
      const photoId = crypto.randomUUID();
      await query(
        `insert into photos (id, trip_id, kind, content_type, bytes) values ($1, $2, $3, 'image/jpeg', $4)`,
        [photoId, tripId, kind, bytes],
      );
      await query(`update trips set ${column} = $2 where id = $1`, [tripId, photoId]);
    }
    await writeAudit(query, tripId, actor, kind === "start_odometer" ? "Replaced the starting odometer photo." : "Replaced the ending odometer photo.");
  });
}

export async function officeAddReceipt(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  receipt: { category: string; amount: number | null; photo: Buffer },
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const countRows = await query<{ n: number }>(`select count(*)::int as n from receipts where trip_id = $1`, [tripId]);
    if (Number(countRows[0]?.n ?? 0) >= MAX_RECEIPTS) {
      throw new HttpError(400, `A trip can have up to ${MAX_RECEIPTS} receipts.`);
    }
    const photoId = crypto.randomUUID();
    await query(
      `insert into photos (id, trip_id, kind, content_type, bytes) values ($1, $2, 'receipt', 'image/jpeg', $3)`,
      [photoId, tripId, receipt.photo],
    );
    await query(
      `insert into receipts (id, trip_id, category, amount, photo_id) values ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), tripId, receipt.category, receipt.amount, photoId],
    );
    await writeAudit(query, tripId, actor, `Added a ${receipt.category} receipt.`);
  });
}

export async function officeDeleteReceipt(tripId: string, actor: OfficeActor, confirmPaid: boolean, receiptId: string) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const removed = await query<{ category: string; photo_id: string | null }>(
      `delete from receipts where id = $1 and trip_id = $2 returning category, photo_id::text`,
      [receiptId, tripId],
    );
    if (removed.length === 0) throw new HttpError(404, "That receipt is not on this trip.");
    if (removed[0]?.photo_id) await query(`delete from photos where id = $1`, [removed[0].photo_id]);
    await writeAudit(query, tripId, actor, `Deleted the ${removed[0]?.category ?? "receipt"}.`);
  });
}

export async function officeAddAdjustment(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  item: { description: string; amount: number; adjustmentDate: string; driverId: string | null },
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    await query(
      `insert into adjustments (id, trip_id, description, amount, adjustment_date, driver_id) values ($1, $2, $3, $4, $5::date, $6)`,
      [crypto.randomUUID(), tripId, item.description, item.amount, item.adjustmentDate, item.driverId],
    );
    await writeAudit(query, tripId, actor, `Added adjustment "${item.description}" (${item.amount}) on ${item.adjustmentDate}.`);
  });
}

export async function officeUpdateAdjustment(
  tripId: string,
  actor: OfficeActor,
  confirmPaid: boolean,
  adjustmentId: string,
  item: { description: string; amount: number; adjustmentDate: string; driverId: string | null },
) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const updated = await query(
      `update adjustments
       set description = $3, amount = $4, adjustment_date = $5::date, driver_id = $6
       where id = $1 and trip_id = $2
       returning id::text`,
      [adjustmentId, tripId, item.description, item.amount, item.adjustmentDate, item.driverId],
    );
    if (updated.length === 0) throw new HttpError(404, "That adjustment is not on this trip.");
    await writeAudit(query, tripId, actor, `Edited adjustment "${item.description}" (${item.amount}) on ${item.adjustmentDate}.`);
  });
}

export async function officeDeleteAdjustment(tripId: string, actor: OfficeActor, confirmPaid: boolean, adjustmentId: string) {
  await withTransaction(async (query) => {
    await lockTrip(query, tripId, confirmPaid);
    const removed = await query<{ description: string }>(
      `delete from adjustments where id = $1 and trip_id = $2 returning description`,
      [adjustmentId, tripId],
    );
    if (removed.length === 0) throw new HttpError(404, "That adjustment is not on this trip.");
    await writeAudit(query, tripId, actor, `Removed adjustment "${removed[0]?.description ?? ""}".`);
  });
}

export async function officeCloseTrip(
  tripId: string,
  actor: OfficeActor,
  input: { endDate: string; endOdometer: number; endPhoto: Buffer | null; notes: string },
) {
  await withTransaction(async (query) => {
    // An open trip that was already marked paid can still be closed.
    const trip = await lockTrip(query, tripId, true);
    if (trip.status !== "open") throw new HttpError(400, "This trip is already closed.");
    let photoId = trip.end_photo_id;
    if (input.endPhoto) {
      photoId = crypto.randomUUID();
      await query(
        `insert into photos (id, trip_id, kind, content_type, bytes) values ($1, $2, 'end_odometer', 'image/jpeg', $3)`,
        [photoId, tripId, input.endPhoto],
      );
    }
    const updated = await query(
      `update trips
       set status = 'closed', end_date = $2::date, end_odometer = $3, end_photo_id = $4, notes = $5, closed_at = now()
       where id = $1 and status = 'open'
       returning id::text`,
      [tripId, input.endDate, input.endOdometer, photoId, input.notes],
    );
    if (updated.length === 0) throw new HttpError(400, "This trip is already closed.");
    await writeAudit(query, tripId, actor, `Closed the trip at ${input.endOdometer} miles.`);
  });
}

export async function officeDeleteTrip(tripId: string) {
  const removed = await withTransaction((query) => removeTrip(query, tripId));
  if (!removed) throw new HttpError(404, "Trip not found.");
}
