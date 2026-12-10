import type { TripQuery } from "./data";
import { isUuid } from "./http";

export function tripQueryFromFields(
  get: (name: string) => string,
  defaults?: { status?: "open" | "closed"; order?: "asc" | "desc" },
): TripQuery {
  const query: TripQuery = { order: defaults?.order ?? "desc", limit: 1000 };
  if (defaults?.status) query.status = defaults.status;
  else {
    const status = get("status");
    if (status === "open" || status === "closed") query.status = status;
  }
  const driver = get("driver").trim();
  if (isUuid(driver)) query.driverId = driver;
  else if (driver) query.driverName = driver.slice(0, 80);
  const truck = get("truck").trim();
  if (isUuid(truck)) query.truckId = truck;
  else if (truck) query.truckNumber = truck.slice(0, 10);
  const from = get("from");
  const to = get("to");
  if (/^\d{4}-\d{2}-\d{2}$/.test(from)) query.from = from;
  if (/^\d{4}-\d{2}-\d{2}$/.test(to)) query.to = to;
  const q = get("q").trim();
  if (q) query.q = q.slice(0, 80);
  return query;
}
