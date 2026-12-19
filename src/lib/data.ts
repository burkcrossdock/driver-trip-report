import { sql, withTransaction, type Sql } from "./db";
import { HttpError } from "./http";
import { MAX_STOPS } from "./constants";
import type { StopKind } from "./pay";
import { summarizeTrips, tripSearchSql, type TripSummary } from "./trip-search";
import { LAST_CLOSED_ODOMETER_JOIN, truckListSql } from "./truck-miles";
import type { DriverRow, TripView, TruckRow } from "./types";

type Row = Record<string, unknown>;

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function numOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = num(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function textOrNull(value: unknown): string | null {
  if (value == null || value === "") return null;
  return String(value);
}

function flag(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

function dateText(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${value.getUTCFullYear()}-${month}-${day}`;
  }
  const raw = String(value);
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1] : raw;
}

function whenText(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    const hour = String(value.getUTCHours()).padStart(2, "0");
    const minute = String(value.getUTCMinutes()).padStart(2, "0");
    return `${value.getUTCFullYear()}-${month}-${day}T${hour}:${minute}`;
  }
  const raw = text(value).replace(" ", "T");
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(raw);
  return match ? match[1] : raw;
}

function futureIso(value: unknown): string | null {
  if (value == null || value === "") return null;
  const time = value instanceof Date ? value.getTime() : Date.parse(String(value));
  if (!Number.isFinite(time) || time <= Date.now()) return null;
  return new Date(time).toISOString();
}

function dbCode(error: unknown): string {
  if (typeof error === "object" && error && "code" in error) return String((error as { code: unknown }).code);
  return "";
}

export function rethrowDb(error: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (dbCode(error) === "23505" || /duplicate key|unique/i.test(message)) {
    if (/phone/i.test(message)) throw new HttpError(400, "That phone number is already on an active driver.");
    if (/truck|number/i.test(message)) throw new HttpError(400, "That truck number is already on the list.");
    if (/driver|name/i.test(message)) throw new HttpError(400, "That driver is already on the list.");
    if (/open|trips_one_open/i.test(message)) {
      throw new HttpError(409, "You already have an open trip. Close it first.");
    }
    throw new HttpError(409, "That is already saved.");
  }
  throw error;
}

export type DriverAuth = {
  id: string;
  name: string;
  active: boolean;
  pinHash: string | null;
  phone: string | null;
  lockedUntil: string | null;
  payRate: number;
};

export async function listActiveDrivers(): Promise<{ id: string; name: string }[]> {
  const rows = await sql<Row>(
    `select id::text as id, name from drivers where active = true order by name`,
  );
  return rows.map((row) => ({ id: text(row.id), name: text(row.name) }));
}

export async function listDriverOptions(): Promise<{ id: string; name: string }[]> {
  const rows = await sql<Row>(`select id::text as id, name from drivers where active = true order by name`);
  return rows.map((row) => ({ id: text(row.id), name: text(row.name) }));
}

export async function listDrivers(): Promise<DriverRow[]> {
  const rows = await sql<Row>(
    `select id::text as id, name, phone, pay_rate::text as pay_rate, active,
            pin_hash is not null as has_pin, locked_until
     from drivers
     order by active desc, name`,
  );
  const locks = await sql<Row>(
    `select subject, locked_until from login_attempts
     where kind = 'phone' and locked_until > now()`,
  );
  const lockedPhones = new Map<string, string | null>();
  for (const lock of locks) lockedPhones.set(text(lock.subject), futureIso(lock.locked_until));
  return rows.map((row) => {
    const phone = textOrNull(row.phone);
    return {
      id: text(row.id),
      name: text(row.name),
      phone,
      payRate: num(row.pay_rate, 0.65),
      active: flag(row.active),
      hasPin: flag(row.has_pin),
      lockedUntil: (phone ? lockedPhones.get(phone) : null) ?? futureIso(row.locked_until),
    };
  });
}

export async function getDriverAuth(id: string): Promise<DriverAuth | null> {
  const rows = await sql<Row>(
    `select id::text as id, name, phone, active, pin_hash, locked_until, pay_rate::text as pay_rate
     from drivers where id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: text(row.id),
    name: text(row.name),
    active: flag(row.active),
    pinHash: textOrNull(row.pin_hash),
    phone: textOrNull(row.phone),
    lockedUntil: futureIso(row.locked_until),
    payRate: num(row.pay_rate, 0.65),
  };
}

export async function clearExpiredDriverLock(id: string) {
  await sql(
    `update drivers set failed_attempts = 0, locked_until = null
     where id = $1 and locked_until is not null and locked_until <= now()`,
    [id],
  );
}

export async function markPinFailure(id: string): Promise<boolean> {
  return withTransaction(async (query) => {
    const rows = await query<Row>(
      `update drivers set failed_attempts = failed_attempts + 1 where id = $1 returning failed_attempts`,
      [id],
    );
    const attempts = num(rows[0]?.failed_attempts);
    if (attempts >= 5) {
      await query(
        `update drivers set failed_attempts = 0, locked_until = now() + interval '15 minutes' where id = $1`,
        [id],
      );
      return true;
    }
    return false;
  });
}

export async function resetPinFailures(id: string) {
  await sql(`update drivers set failed_attempts = 0, locked_until = null where id = $1`, [id]);
}

export async function clearPhoneLoginLock(phone: string) {
  await sql(`delete from login_attempts where kind = 'phone' and subject = $1`, [phone]);
}

export async function loginLocked(kind: "phone" | "ip", subject: string): Promise<boolean> {
  const rows = await sql<Row>(
    `select locked_until from login_attempts where kind = $1 and subject = $2 and locked_until > now()`,
    [kind, subject],
  );
  return rows.length > 0;
}

/** Counts a failed sign-in. Returns true when this attempt starts a 15-minute lock. */
export async function recordLoginFailure(kind: "phone" | "ip", subject: string): Promise<boolean> {
  const key = subject.slice(0, 120);
  return withTransaction(async (query) => {
    const rows = await query<Row>(
      `select failed_attempts, window_started_at, locked_until
       from login_attempts where kind = $1 and subject = $2 for update`,
      [kind, key],
    );
    const row = rows[0];
    if (row?.locked_until && new Date(text(row.locked_until)).getTime() > Date.now()) return true;
    const windowStarted = row?.window_started_at ? new Date(text(row.window_started_at)).getTime() : 0;
    const inWindow = Boolean(row) && Date.now() - windowStarted < 15 * 60 * 1000;
    const attempts = (inWindow ? num(row?.failed_attempts) : 0) + 1;
    const locked = attempts >= 5;
    if (!row) {
      await query(
        `insert into login_attempts (id, kind, subject, failed_attempts, window_started_at, locked_until)
         values ($1, $2, $3, $4, now(), case when $5::boolean then now() + interval '15 minutes' else null end)`,
        [crypto.randomUUID(), kind, key, locked ? 0 : attempts, locked],
      );
    } else {
      await query(
        `update login_attempts
         set failed_attempts = $3,
             window_started_at = case when $4::boolean then now() else window_started_at end,
             locked_until = case when $5::boolean then now() + interval '15 minutes' else null end
         where kind = $1 and subject = $2`,
        [kind, key, locked ? 0 : attempts, !inWindow, locked],
      );
    }
    return locked;
  });
}

export async function clearLoginFailures(kind: "phone" | "ip", subject: string) {
  await sql(`delete from login_attempts where kind = $1 and subject = $2`, [kind, subject.slice(0, 120)]);
}

export async function listDriversForLogin(): Promise<{ id: string; active: boolean; phone: string | null; pinHash: string | null }[]> {
  const rows = await sql<Row>(`select id::text as id, active, phone, pin_hash from drivers`);
  return rows.map((row) => ({
    id: text(row.id),
    active: flag(row.active),
    phone: textOrNull(row.phone),
    pinHash: textOrNull(row.pin_hash),
  }));
}

export async function createDriver(input: { name: string; payRate: number; pinHash: string | null; phone: string | null }) {
  try {
    await sql(
      `insert into drivers (id, name, pay_rate, pin_hash, phone) values ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), input.name, input.payRate, input.pinHash, input.phone],
    );
  } catch (error) {
    rethrowDb(error);
  }
}

export async function updateDriver(
  id: string,
  input: { name: string; payRate: number; active: boolean; pinHash?: string | null; phone: string | null; unlock?: boolean },
) {
  try {
    const rows = await sql(
      `update drivers
       set name = $2,
           pay_rate = $3,
           active = $4,
           phone = $5,
           pin_hash = case when $6::boolean then $7::text else pin_hash end,
           failed_attempts = case when $6::boolean or $8::boolean then 0 else failed_attempts end,
           locked_until = case when $6::boolean or $8::boolean then null else locked_until end
       where id = $1
       returning id::text`,
      [id, input.name, input.payRate, input.active, input.phone, input.pinHash != null, input.pinHash ?? null, input.unlock === true],
    );
    if (rows.length === 0) throw new HttpError(404, "That driver is not on the list.");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    rethrowDb(error);
  }
}

function truckRow(row: Row): TruckRow {
  return {
    id: text(row.id),
    number: text(row.number),
    active: flag(row.active),
    lastEndMiles: numOrNull(row.last_end_miles),
  };
}

export async function listTrucks(activeOnly = false): Promise<TruckRow[]> {
  const rows = await sql<Row>(truckListSql(activeOnly));
  return rows.map(truckRow);
}

export async function getTruck(id: string): Promise<TruckRow | null> {
  const rows = await sql<Row>(
    `select t.id::text as id, t.number, t.active, latest.end_odometer::text as last_end_miles
     from trucks t
     ${LAST_CLOSED_ODOMETER_JOIN}
     where t.id = $1`,
    [id],
  );
  const row = rows[0];
  if (!row) return null;
  return truckRow(row);
}

export async function createTruck(number: string) {
  try {
    await sql(`insert into trucks (id, number) values ($1, $2)`, [crypto.randomUUID(), number]);
  } catch (error) {
    rethrowDb(error);
  }
}

export async function updateTruck(id: string, input: { number: string; active: boolean }) {
  try {
    const rows = await sql(
      `update trucks set number = $2, active = $3 where id = $1 returning id::text`,
      [id, input.number, input.active],
    );
    if (rows.length === 0) throw new HttpError(404, "That truck is not on the list.");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    rethrowDb(error);
  }
}

export async function getAdminLock(): Promise<string | null> {
  const rows = await sql<Row>(`select locked_until from admin_attempts where id = 1`);
  return futureIso(rows[0]?.locked_until);
}

export async function clearExpiredAdminLock() {
  await sql(
    `update admin_attempts set failed_attempts = 0, locked_until = null
     where id = 1 and locked_until is not null and locked_until <= now()`,
  );
}

export async function markAdminFailure(): Promise<boolean> {
  return withTransaction(async (query) => {
    const rows = await query<Row>(
      `update admin_attempts set failed_attempts = failed_attempts + 1 where id = 1 returning failed_attempts`,
    );
    if (num(rows[0]?.failed_attempts) >= 5) {
      await query(
        `update admin_attempts set failed_attempts = 0, locked_until = now() + interval '15 minutes' where id = 1`,
      );
      return true;
    }
    return false;
  });
}

export async function resetAdminFailures() {
  await sql(`update admin_attempts set failed_attempts = 0, locked_until = null where id = 1`);
}

export type TripQuery = {
  id?: string;
  driverId?: string;
  participantId?: string;
  truckId?: string;
  driverName?: string;
  truckNumber?: string;
  status?: "open" | "closed";
  /** Closed trips only. true = marked paid, false = closed and still unpaid. */
  paid?: boolean;
  from?: string;
  to?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
  q?: string;
  withAudit?: boolean;
};

function tripFilter(query: TripQuery) {
  const clauses = ["true"];
  const params: unknown[] = [];
  const add = (expression: string, value: unknown) => {
    params.push(value);
    clauses.push(expression.replaceAll("?", `$${params.length}`));
  };
  const addMany = (expression: string, values: unknown[]) => {
    let sqlText = expression;
    for (const value of values) {
      params.push(value);
      sqlText = sqlText.replace("?", `$${params.length}`);
    }
    clauses.push(sqlText);
  };
  if (query.id) add("t.id = ?::uuid", query.id);
  if (query.status === "open" || query.status === "closed") clauses.push(`t.status = '${query.status}'`);
  if (query.paid === true) clauses.push("t.status = 'closed' and t.paid_on is not null");
  if (query.paid === false) clauses.push("t.status = 'closed' and t.paid_on is null");
  if (query.driverId) add("t.driver_id = ?::uuid", query.driverId);
  if (query.participantId) addMany("(t.driver_id = ?::uuid or t.co_driver_id = ?::uuid)", [query.participantId, query.participantId]);
  if (query.truckId) add("t.truck_id = ?::uuid", query.truckId);
  if (query.driverName) add("lower(d.name) = lower(?)", query.driverName);
  if (query.truckNumber) add("tr.number = ?", query.truckNumber);
  if (query.from) add("t.start_date >= ?::date", query.from);
  if (query.to) add("t.start_date <= ?::date", query.to);
  const search = tripSearchSql(query.q ?? "");
  if (search) addMany(search.sql, search.params);
  const order =
    query.order === "asc"
      ? "order by t.start_date asc, t.created_at asc"
      : "order by t.start_date desc, t.created_at desc";
  const limit = Math.min(Math.max(query.limit ?? 1000, 1), 1000);
  const offset = Math.min(Math.max(query.offset ?? 0, 0), 100_000);
  return { where: clauses.join(" and "), params, order, limit, offset };
}

function mapTrip(
  row: Row,
  stops: TripView["stops"],
  receipts: TripView["receipts"],
  adjustments: TripView["adjustments"] = [],
  audit: TripView["audit"] = [],
): TripView {
  const paidVia = textOrNull(row.paid_via);
  return {
    id: text(row.id),
    status: row.status === "closed" ? "closed" : "open",
    driverId: text(row.driver_id),
    driverName: text(row.driver_name),
    driverCurrentRate: num(row.driver_rate, 0.65),
    payRate: num(row.pay_rate, 0.65),
    truckId: text(row.truck_id),
    truckNumber: text(row.truck_number),
    startDate: dateText(row.start_date) ?? "",
    startOdometer: num(row.start_odometer),
    startPhotoId: textOrNull(row.start_photo_id),
    endDate: dateText(row.end_date),
    endOdometer: row.end_odometer == null ? null : num(row.end_odometer),
    endPhotoId: textOrNull(row.end_photo_id),
    notes: text(row.notes),
    tips: num(row.tips),
    paidStopCountOverride: row.paid_stop_count_override == null ? null : num(row.paid_stop_count_override),
    stopPayOverride: numOrNull(row.stop_pay_override),
    reimburseOverride: numOrNull(row.reimburse_override),
    paidOn: dateText(row.paid_on),
    paidVia: paidVia === "ACH" || paidVia === "Zelle" ? paidVia : null,
    closedAt: textOrNull(row.closed_at),
    isTeam: flag(row.is_team),
    coDriverId: textOrNull(row.co_driver_id),
    coDriverName: textOrNull(row.co_driver_name),
    teamPayMode: row.team_pay_mode === "split" || row.team_pay_mode === "single" ? row.team_pay_mode : null,
    teamPayRecipientId: textOrNull(row.team_pay_recipient_id),
    teamPayRecipientName: textOrNull(row.team_pay_recipient_name),
    stops,
    receipts,
    adjustments,
    audit,
  };
}

export async function queryTrips(query: TripQuery): Promise<TripView[]> {
  const filter = tripFilter(query);
  const limitIndex = filter.params.length + 1;
  const offsetIndex = filter.params.length + 2;
  const trips = await sql<Row>(
    `select t.id::text as id, t.status, t.driver_id::text as driver_id, d.name as driver_name,
            d.pay_rate::text as driver_rate, t.pay_rate::text as pay_rate,
            t.truck_id::text as truck_id, tr.number as truck_number,
            to_char(t.start_date, 'YYYY-MM-DD') as start_date,
            t.start_odometer, t.start_photo_id::text as start_photo_id,
            to_char(t.end_date, 'YYYY-MM-DD') as end_date,
            t.end_odometer, t.end_photo_id::text as end_photo_id,
            t.notes, t.tips::text as tips,
            t.paid_stop_count_override, t.stop_pay_override::text as stop_pay_override,
            t.reimburse_override::text as reimburse_override,
            to_char(t.paid_on, 'YYYY-MM-DD') as paid_on, t.paid_via,
            to_char(t.closed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as closed_at,
            t.is_team, t.co_driver_id::text as co_driver_id, cd.name as co_driver_name,
            t.team_pay_mode, t.team_pay_recipient_id::text as team_pay_recipient_id,
            payee.name as team_pay_recipient_name
     from trips t
     join drivers d on d.id = t.driver_id
     left join drivers cd on cd.id = t.co_driver_id
     left join drivers payee on payee.id = t.team_pay_recipient_id
     join trucks tr on tr.id = t.truck_id
     where ${filter.where}
     ${filter.order}
     limit $${limitIndex} offset $${offsetIndex}`,
    [...filter.params, filter.limit, filter.offset],
  );
  if (trips.length === 0) return [];
  const ids = trips.map((row) => text(row.id));
  const idSql = ids.map((_, index) => `$${index + 1}::uuid`).join(", ");
  const stops = await sql<Row>(
    `select s.trip_id::text as trip_id, s.id::text as id, s.position,
            to_char(s.occurred_at, 'YYYY-MM-DD"T"HH24:MI') as occurred_local,
            s.city, s.state, s.stop_type, s.pay_override::text as pay_override
     from stops s
     where s.trip_id in (${idSql})
     order by s.position, s.created_at`,
    ids,
  );
  const receipts = await sql<Row>(
    `select r.trip_id::text as trip_id, r.id::text as id, r.category,
            r.amount::text as amount, r.photo_id::text as photo_id
     from receipts r
     where r.trip_id in (${idSql})
     order by r.created_at`,
    ids,
  );
  const stopsByTrip = new Map<string, TripView["stops"]>();
  for (const row of stops) {
    const tripId = text(row.trip_id);
    const list = stopsByTrip.get(tripId) ?? [];
    const rawType = text(row.stop_type);
    const stopType: StopKind =
      rawType === "delivery" || rawType === "parking" || rawType === "repair_shop" || rawType === "home" || rawType === "pickup"
        ? rawType
        : "pickup";
    list.push({
      id: text(row.id),
      position: num(row.position),
      occurredLocal: whenText(row.occurred_local),
      city: text(row.city),
      state: text(row.state),
      stopType,
      payOverride: numOrNull(row.pay_override),
    });
    stopsByTrip.set(tripId, list);
  }
  const receiptsByTrip = new Map<string, TripView["receipts"]>();
  for (const row of receipts) {
    const tripId = text(row.trip_id);
    const list = receiptsByTrip.get(tripId) ?? [];
    list.push({
      id: text(row.id),
      category: text(row.category),
      amount: numOrNull(row.amount),
      photoId: textOrNull(row.photo_id),
    });
    receiptsByTrip.set(tripId, list);
  }
  const adjustments = await sql<Row>(
    `select a.trip_id::text as trip_id, a.id::text as id, a.description, a.amount::text as amount,
            to_char(a.adjustment_date, 'YYYY-MM-DD') as adjustment_date,
            to_char(a.created_at at time zone 'America/Los_Angeles', 'YYYY-MM-DD') as created_on,
            a.driver_id::text as adjustment_driver_id
     from adjustments a
     where a.trip_id in (${idSql})
     order by coalesce(a.adjustment_date, (a.created_at at time zone 'America/Los_Angeles')::date), a.created_at`,
    ids,
  );
  const auditRows = query.withAudit === false
    ? []
    : await sql<Row>(
      `select g.trip_id::text as trip_id, g.id::text as id, g.actor, g.actor_label, g.summary,
              to_char(g.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI') as created_at
       from audit_log g
       where g.trip_id in (${idSql})
       order by g.created_at desc`,
      ids,
    );
  const adjustmentsByTrip = new Map<string, TripView["adjustments"]>();
  for (const row of adjustments) {
    const tripId = text(row.trip_id);
    const list = adjustmentsByTrip.get(tripId) ?? [];
    list.push({
      id: text(row.id),
      description: text(row.description),
      amount: num(row.amount),
      adjustmentDate: dateText(row.adjustment_date),
      createdOn: dateText(row.created_on),
      driverId: textOrNull(row.adjustment_driver_id),
    });
    adjustmentsByTrip.set(tripId, list);
  }
  const auditByTrip = new Map<string, TripView["audit"]>();
  for (const row of auditRows) {
    const tripId = text(row.trip_id);
    const list = auditByTrip.get(tripId) ?? [];
    const actor = row.actor === "driver" ? "driver" : "admin";
    list.push({
      id: text(row.id),
      actor,
      actorLabel: text(row.actor_label),
      summary: text(row.summary),
      createdAt: text(row.created_at),
    });
    auditByTrip.set(tripId, list);
  }
  return trips.map((row) =>
    mapTrip(
      row,
      stopsByTrip.get(text(row.id)) ?? [],
      receiptsByTrip.get(text(row.id)) ?? [],
      adjustmentsByTrip.get(text(row.id)) ?? [],
      auditByTrip.get(text(row.id)) ?? [],
    ),
  );
}

export async function queryTripScope(query: TripQuery): Promise<{
  count: number;
  drivers: number;
  trucks: number;
  driverName: string | null;
  truckNumber: string | null;
}> {
  const filter = tripFilter(query);
  const rows = await sql<Row>(
    `select count(*)::int as count,
            count(distinct t.driver_id)::int as drivers,
            count(distinct t.truck_id)::int as trucks,
            min(d.name) as driver_name,
            min(tr.number) as truck_number
     from trips t
     join drivers d on d.id = t.driver_id
     left join drivers cd on cd.id = t.co_driver_id
     join trucks tr on tr.id = t.truck_id
     where ${filter.where}`,
    filter.params,
  );
  const row = rows[0];
  return {
    count: num(row?.count),
    drivers: num(row?.drivers),
    trucks: num(row?.trucks),
    driverName: row?.driver_name == null ? null : text(row.driver_name),
    truckNumber: row?.truck_number == null ? null : text(row.truck_number),
  };
}

export async function summarizeMatchingTrips(query: TripQuery): Promise<TripSummary> {
  const summary: TripSummary = { count: 0, miles: 0, pay: 0, paid: 0, unpaid: 0 };
  const pageSize = 50;
  for (let offset = 0; offset < 5000; offset += pageSize) {
    const page = await queryTrips({ ...query, limit: pageSize, offset, withAudit: false });
    const part = summarizeTrips(page);
    summary.count += part.count;
    summary.miles += part.miles;
    summary.pay += part.pay;
    summary.paid += part.paid;
    summary.unpaid += part.unpaid;
    if (page.length < pageSize) break;
  }
  return summary;
}

export async function getTrip(id: string): Promise<TripView | null> {
  const trips = await queryTrips({ id, limit: 1 });
  return trips[0] ?? null;
}

export async function loadDriverHome(driverId: string) {
  const [trucks, trips] = await Promise.all([
    listTrucks(true),
    queryTrips({ participantId: driverId, order: "desc", limit: 200 }),
  ]);
  return { trucks, openTrip: trips.find((trip) => trip.status === "open") ?? null, trips };
}

async function driverHasOpenTrip(query: Sql, driverId: string): Promise<boolean> {
  const rows = await query<Row>(
    `select id::text as id from trips where status = 'open' and (driver_id = $1 or co_driver_id = $1) limit 1`,
    [driverId],
  );
  return rows.length > 0;
}

async function lockOpenTrip(query: Sql, tripId: string, driverId: string) {
  const rows = await query<Row>(
    `select status, driver_id::text as driver_id, is_team, co_driver_id::text as co_driver_id
     from trips where id = $1 for update`,
    [tripId],
  );
  const row = rows[0];
  const onTrip = row && (text(row.driver_id) === driverId || (flag(row.is_team) && textOrNull(row.co_driver_id) === driverId));
  if (!onTrip) throw new HttpError(404, "Trip not found.");
  if (row.status !== "open") throw new HttpError(400, "This trip is closed.");
}

export async function createTrip(input: {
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
}): Promise<string> {
  try {
    return await withTransaction(async (query) => {
      if (await driverHasOpenTrip(query, input.driverId)) {
        throw new HttpError(400, "You already have an open trip.");
      }
      if (input.isTeam && input.coDriverId) {
        if (await driverHasOpenTrip(query, input.coDriverId)) {
          throw new HttpError(400, "That co-driver already has an open trip.");
        }
      }
      const id = crypto.randomUUID();
      await query(
        `insert into trips (
           id, driver_id, truck_id, status, start_date, start_odometer, pay_rate,
           is_team, co_driver_id, team_pay_mode, team_pay_recipient_id
         ) values ($1, $2, $3, 'open', $4::date, $5, $6, $7, $8, $9, $10)`,
        [
          id,
          input.driverId,
          input.truckId,
          input.startDate,
          input.startOdometer,
          input.payRate,
          input.isTeam === true,
          input.isTeam ? input.coDriverId ?? null : null,
          input.isTeam ? input.teamPayMode ?? "split" : null,
          input.isTeam && input.teamPayMode === "single" ? input.teamPayRecipientId ?? null : null,
        ],
      );
      if (input.startPhoto) {
        const photoId = crypto.randomUUID();
        await query(
          `insert into photos (id, trip_id, kind, content_type, bytes) values ($1, $2, 'start_odometer', 'image/jpeg', $3)`,
          [photoId, id, input.startPhoto],
        );
        await query(`update trips set start_photo_id = $1 where id = $2`, [photoId, id]);
      }
      return id;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    rethrowDb(error);
  }
}

export async function addStops(
  tripId: string,
  driverId: string,
  stops: { occurredLocal: string; city: string; state: string; stopType: StopKind }[],
) {
  await withTransaction(async (query) => {
    await lockOpenTrip(query, tripId, driverId);
    const countRows = await query<Row>(`select count(*)::int as n from stops where trip_id = $1`, [tripId]);
    if (num(countRows[0]?.n) + stops.length > MAX_STOPS) {
      throw new HttpError(400, `A trip can have up to ${MAX_STOPS} stops.`);
    }
    const maxRows = await query<Row>(
      `select coalesce(max(position), 0)::int as m from stops where trip_id = $1`,
      [tripId],
    );
    let position = num(maxRows[0]?.m);
    for (const stop of stops) {
      position += 1;
      await query(
        `insert into stops (id, trip_id, position, occurred_at, city, state, stop_type)
         values ($1, $2, $3, $4::timestamp, $5, $6, $7)`,
        [crypto.randomUUID(), tripId, position, stop.occurredLocal.replace("T", " "), stop.city, stop.state, stop.stopType],
      );
    }
  });
}

export async function updateStop(
  tripId: string,
  driverId: string,
  stopId: string,
  stop: { occurredLocal: string; city: string; state: string; stopType: StopKind },
) {
  await withTransaction(async (query) => {
    await lockOpenTrip(query, tripId, driverId);
    const rows = await query(
      `update stops
       set occurred_at = $3::timestamp, city = $4, state = $5, stop_type = $6
       where id = $1 and trip_id = $2
       returning id::text`,
      [stopId, tripId, stop.occurredLocal.replace("T", " "), stop.city, stop.state, stop.stopType],
    );
    if (rows.length === 0) throw new HttpError(404, "That stop is not on this trip.");
  });
}

export async function deleteStop(tripId: string, driverId: string, stopId: string) {
  await withTransaction(async (query) => {
    await lockOpenTrip(query, tripId, driverId);
    const removed = await query(`delete from stops where id = $1 and trip_id = $2 returning id::text`, [stopId, tripId]);
    if (removed.length === 0) throw new HttpError(404, "That stop is not on this trip.");
    const left = await query<Row>(
      `select id::text as id from stops where trip_id = $1 order by position, created_at`,
      [tripId],
    );
    for (let index = 0; index < left.length; index += 1) {
      await query(`update stops set position = $1 where id = $2`, [index + 1, text(left[index]?.id)]);
    }
  });
}

export async function reorderStops(tripId: string, driverId: string, orderedIds: string[]) {
  await withTransaction(async (query) => {
    await lockOpenTrip(query, tripId, driverId);
    const rows = await query<Row>(`select id::text as id from stops where trip_id = $1`, [tripId]);
    const existing = rows.map((row) => text(row.id));
    if (orderedIds.length !== existing.length || existing.some((id) => !orderedIds.includes(id))) {
      throw new HttpError(400, "The stop list changed. Reload and try again.");
    }
    for (let index = 0; index < orderedIds.length; index += 1) {
      await query(`update stops set position = $1 where id = $2 and trip_id = $3`, [index + 1, orderedIds[index], tripId]);
    }
  });
}

export async function closeTrip(
  tripId: string,
  driverId: string,
  input: {
    endDate: string;
    endOdometer: number;
    endPhoto: Buffer | null;
    notes: string;
    receipts: { category: string; amount: number | null; photo: Buffer }[];
    isTeam: boolean;
    coDriverId: string | null;
    teamPayMode: "split" | "single" | null;
    teamPayRecipientId: string | null;
  },
) {
  await withTransaction(async (query) => {
    await lockOpenTrip(query, tripId, driverId);
    if (input.isTeam && input.coDriverId) {
      const busy = await query<Row>(
        `select id::text as id from trips
         where status = 'open' and id <> $1 and (driver_id = $2 or co_driver_id = $2)
         limit 1`,
        [tripId, input.coDriverId],
      );
      if (busy.length > 0) throw new HttpError(400, "That co-driver already has an open trip.");
    }
    let endPhotoId: string | null = null;
    if (input.endPhoto) {
      endPhotoId = crypto.randomUUID();
      await query(
        `insert into photos (id, trip_id, kind, content_type, bytes) values ($1, $2, 'end_odometer', 'image/jpeg', $3)`,
        [endPhotoId, tripId, input.endPhoto],
      );
    }
    for (const receipt of input.receipts) {
      const photoId = crypto.randomUUID();
      await query(
        `insert into photos (id, trip_id, kind, content_type, bytes) values ($1, $2, 'receipt', 'image/jpeg', $3)`,
        [photoId, tripId, receipt.photo],
      );
      await query(
        `insert into receipts (id, trip_id, category, amount, photo_id) values ($1, $2, $3, $4, $5)`,
        [crypto.randomUUID(), tripId, receipt.category, receipt.amount, photoId],
      );
    }
    const updated = await query(
      `update trips
       set status = 'closed', end_date = $2::date, end_odometer = $3, end_photo_id = $4,
           notes = $5, closed_at = now(),
           is_team = $6, co_driver_id = $7, team_pay_mode = $8, team_pay_recipient_id = $9
       where id = $1 and status = 'open'
       returning id::text`,
      [
        tripId,
        input.endDate,
        input.endOdometer,
        endPhotoId,
        input.notes,
        input.isTeam,
        input.coDriverId,
        input.teamPayMode,
        input.teamPayRecipientId,
      ],
    );
    if (updated.length === 0) throw new HttpError(400, "This trip is already closed.");
  });
}

export async function updateTripOffice(
  tripId: string,
  input: {
    payRate: number;
    tips: number;
    paidStopCountOverride: number | null;
    stopPayOverride: number | null;
    reimburseOverride: number | null;
    notes: string;
    paidOn: string | null;
    paidVia: "ACH" | "Zelle" | null;
  },
) {
  const rows = await sql(
    `update trips
     set pay_rate = $2, tips = $3, paid_stop_count_override = $4, stop_pay_override = $5,
         reimburse_override = $6, notes = $7, paid_on = $8::date, paid_via = $9
     where id = $1 and status = 'closed'
     returning id::text`,
    [
      tripId,
      input.payRate,
      input.tips,
      input.paidStopCountOverride,
      input.stopPayOverride,
      input.reimburseOverride,
      input.notes,
      input.paidOn,
      input.paidVia,
    ],
  );
  if (rows.length === 0) throw new HttpError(400, "Pay can be saved after the trip is closed.");
}

export async function getPhotoForViewer(photoId: string, viewer: { role: "driver" | "admin"; driverId?: string }) {
  const rows = await sql<Row>(
    `select p.bytes, t.driver_id::text as driver_id, t.is_team, t.co_driver_id::text as co_driver_id
     from photos p
     join trips t on t.id = p.trip_id
     where p.id = $1`,
    [photoId],
  );
  const row = rows[0];
  if (!row) return null;
  const allowed = viewer.role !== "driver" || text(row.driver_id) === viewer.driverId
    || (flag(row.is_team) && textOrNull(row.co_driver_id) === viewer.driverId);
  if (!allowed) return null;
  return bytesOf(row.bytes);
}

function bytesOf(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === "string") {
    if (value.startsWith("\\x")) return Buffer.from(value.slice(2), "hex");
    return Buffer.from(value, "base64");
  }
  throw new HttpError(404, "Photo not found.");
}
