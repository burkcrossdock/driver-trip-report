import { formatMiles } from "./dates";

/** Latest closed trip with an ending odometer, per truck. Open trips are skipped. */
export const LAST_CLOSED_ODOMETER_JOIN = `
left join lateral (
  select end_odometer
  from trips
  where truck_id = t.id
    and status = 'closed'
    and end_odometer is not null
  order by closed_at desc nulls last, end_date desc nulls last, created_at desc, id desc
  limit 1
) latest on true
`;

export function truckListSql(activeOnly: boolean): string {
  return `select t.id::text as id, t.number, t.active, latest.end_odometer::text as last_end_miles
     from trucks t
     ${LAST_CLOSED_ODOMETER_JOIN}
     ${activeOnly ? "where t.active = true" : ""}
     order by length(t.number), t.number`;
}

export function startMilesText(lastEndMiles: number | null | undefined): string {
  if (lastEndMiles == null) return "";
  return formatMiles(lastEndMiles);
}

/** Replace the field only when it is empty or still the previous truck's auto-fill. */
export function chooseStartMiles(input: {
  current: string;
  autoFilled: string;
  lastEndMiles: number | null;
}): { miles: string; autoFilled: string; fromLastTrip: boolean } {
  const next = startMilesText(input.lastEndMiles);
  const replace = input.current === "" || input.current === input.autoFilled;
  const miles = replace ? next : input.current;
  const autoFilled = replace ? next : input.autoFilled;
  return { miles, autoFilled, fromLastTrip: miles !== "" && miles === autoFilled };
}
