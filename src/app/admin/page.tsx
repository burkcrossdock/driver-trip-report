import { AdminLogin } from "@/components/AdminLogin";
import { OfficeCreateTrip } from "@/components/OfficeCreateTrip";
import { OfficeNav } from "@/components/OfficeNav";
import { Shell } from "@/components/Shell";
import { SignOutButton } from "@/components/SignOutButton";
import { adminPasswordConfigured, getSession } from "@/lib/auth";
import { listDrivers, listTrucks, queryTrips } from "@/lib/data";
import { tripQueryFromFields } from "@/lib/filters";
import { formatMiles, prettyDate } from "@/lib/dates";
import { formatMoney, settleClosedTrip } from "@/lib/pay";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (session?.role !== "admin") return <AdminLogin configured={adminPasswordConfigured()} />;
  const raw = await searchParams;
  const get = (name: string) => {
    const value = raw[name];
    return Array.isArray(value) ? value[0] ?? "" : value ?? "";
  };
  const query = tripQueryFromFields(get);
  const [trips, drivers, trucks] = await Promise.all([
    queryTrips(query),
    listDrivers(),
    listTrucks(false),
  ]);
  const exportParams = new URLSearchParams();
  if (get("driver")) exportParams.set("driver", get("driver"));
  if (get("truck")) exportParams.set("truck", get("truck"));
  if (get("from")) exportParams.set("from", get("from"));
  if (get("to")) exportParams.set("to", get("to"));
  const exportHref = `/api/admin/export?${exportParams.toString()}`;

  return (
    <Shell wide title="Trips" subtitle="Office" action={<SignOutButton to="/admin" />}>
      <OfficeNav current="trips" exportHref={exportHref} />
      <OfficeCreateTrip drivers={drivers} trucks={trucks} />
      <form className="card filters" method="get">
        <label className="field">
          <span className="label">Driver</span>
          <select className="select" name="driver" defaultValue={get("driver")}>
            <option value="">All drivers</option>
            {drivers.map((driver) => (
              <option key={driver.id} value={driver.id}>{driver.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="label">Truck</span>
          <select className="select" name="truck" defaultValue={get("truck")}>
            <option value="">All trucks</option>
            {trucks.map((truck) => (
              <option key={truck.id} value={truck.id}>{truck.number}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="label">Status</span>
          <select className="select" name="status" defaultValue={get("status")}>
            <option value="">Open and closed</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
        </label>
        <label className="field">
          <span className="label">From</span>
          <input className="input" type="date" name="from" defaultValue={get("from")} />
        </label>
        <label className="field">
          <span className="label">To</span>
          <input className="input" type="date" name="to" defaultValue={get("to")} />
        </label>
        <button className="btn btn-primary btn-block">Apply</button>
      </form>
      {trips.length === 0 ? <p className="muted">No trips match.</p> : null}
      {trips.map((trip) => {
        const pay = settleClosedTrip(trip);
        return (
          <article key={trip.id} className="card">
            <div className="split">
              <strong>{trip.driverName}</strong>
              <span className={trip.status === "open" ? "badge badge-open" : "badge badge-closed"}>
                {trip.paidOn ? "Paid" : trip.status === "open" ? "Open" : "Closed"}
              </span>
            </div>
            <p>Truck {trip.truckNumber}</p>
            <p>
              {prettyDate(trip.startDate)}
              {trip.endDate ? ` – ${prettyDate(trip.endDate)}` : ""}
            </p>
            {pay ? (
              <p>{formatMiles(pay.totalMiles)} miles · {formatMoney(pay.totalPay)}</p>
            ) : (
              <p>{trip.stops.length} stop{trip.stops.length === 1 ? "" : "s"}</p>
            )}
            <a className="btn btn-secondary btn-block" href={`/admin/trips/${trip.id}`}>Open</a>
          </article>
        );
      })}
    </Shell>
  );
}
