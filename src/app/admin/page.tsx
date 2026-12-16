import { AdminLogin } from "@/components/AdminLogin";
import { OfficeCreateTrip } from "@/components/OfficeCreateTrip";
import { OfficeNav } from "@/components/OfficeNav";
import { Shell } from "@/components/Shell";
import { SignOutButton } from "@/components/SignOutButton";
import { TripSearch } from "@/components/TripSearch";
import { adminPasswordConfigured, getSession } from "@/lib/auth";
import { listDrivers, listTrucks, queryTripScope, queryTrips, summarizeMatchingTrips } from "@/lib/data";
import { tripQueryFromFields } from "@/lib/filters";
import { formatMiles, prettyDate } from "@/lib/dates";
import { formatMoney, settleClosedTrip } from "@/lib/pay";
import { listOffset } from "@/lib/trip-search";
import type { TripView } from "@/lib/types";

const PAGE_SIZE = 20;

export const dynamic = "force-dynamic";

function TripCard({ trip }: { trip: TripView }) {
  const pay = settleClosedTrip(trip);
  return (
    <article className="card">
      <div className="split">
        <strong>{trip.isTeam && trip.coDriverName ? `${trip.driverName} + ${trip.coDriverName}` : trip.driverName}</strong>
        {trip.isTeam ? <span className="badge badge-park">Team</span> : null}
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
}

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
  const filtering = Boolean(get("q") || get("driver") || get("truck") || get("status") || get("from") || get("to"));
  const offset = listOffset(get("offset"));
  const query = tripQueryFromFields(get);
  const kept = new URLSearchParams();
  for (const key of ["q", "driver", "truck", "status", "from", "to"]) {
    if (get(key)) kept.set(key, get(key));
  }
  const exportParams = new URLSearchParams(kept);
  exportParams.delete("status");
  const exportHref = `/api/admin/export?${exportParams.toString()}`;
  const nextPage = new URLSearchParams(kept);
  nextPage.set("offset", String(offset + PAGE_SIZE));
  const previousPage = new URLSearchParams(kept);
  if (offset > PAGE_SIZE) previousPage.set("offset", String(offset - PAGE_SIZE));

  const [drivers, trucks, openTrips, page] = await Promise.all([
    listDrivers(),
    listTrucks(false),
    filtering ? Promise.resolve([]) : queryTrips({ status: "open", order: "desc", limit: 1000, withAudit: false }),
    queryTrips({
      ...(filtering ? query : { status: "closed" as const, order: "desc" as const }),
      limit: PAGE_SIZE + 1,
      offset,
      withAudit: false,
    }),
  ]);
  const hasMore = page.length > PAGE_SIZE;
  const listed = page.slice(0, PAGE_SIZE);
  const scope = filtering ? await queryTripScope(query) : null;
  const summary = scope && (scope.drivers === 1 || scope.trucks === 1) ? await summarizeMatchingTrips(query) : null;
  const summaryWho = [
    scope?.drivers === 1 ? scope.driverName : "",
    scope?.trucks === 1 && scope.truckNumber ? `Truck ${scope.truckNumber}` : "",
  ].filter(Boolean).join(" · ");

  return (
    <Shell wide title="Trips" subtitle="Office" action={<SignOutButton to="/admin" />}>
      <OfficeNav current="trips" exportHref={exportHref} />
      {get("deleted") === "1" ? <p className="banner banner-ok" role="status">Trip deleted</p> : null}
      <TripSearch query={get("q")} />
      <form className="card filters" method="get">
        {get("q") ? <input type="hidden" name="q" value={get("q")} /> : null}
        {get("driver") ? <input type="hidden" name="driver" value={get("driver")} /> : null}
        {get("truck") ? <input type="hidden" name="truck" value={get("truck")} /> : null}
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
      {filtering ? (
        <p className="split">
          <span>{summaryWho || get("q") || "Filtered trips"}</span>
          <a href="/admin">All trips</a>
        </p>
      ) : null}
      {summary ? (
        <section className="card">
          <p className="kicker">{summaryWho || "These trips"}</p>
          <p>{summary.count} trip{summary.count === 1 ? "" : "s"} · {formatMiles(summary.miles)} miles · {formatMoney(summary.pay)}</p>
          <p>{summary.paid} paid · {summary.unpaid} unpaid</p>
        </section>
      ) : null}
      {filtering ? (
        <>
          {listed.length === 0 ? <p className="muted">No trips match.</p> : null}
          {listed.map((trip) => <TripCard key={trip.id} trip={trip} />)}
        </>
      ) : (
        <>
          <h2 className="card-title">Open trips ({openTrips.length})</h2>
          {openTrips.length === 0 ? <p className="muted">No open trips.</p> : null}
          {openTrips.map((trip) => <TripCard key={trip.id} trip={trip} />)}
          <h2 className="card-title">Recent closed & paid trips</h2>
          {listed.length === 0 ? <p className="muted">No closed trips.</p> : null}
          {listed.map((trip) => <TripCard key={trip.id} trip={trip} />)}
        </>
      )}
      {hasMore ? <a className="btn btn-secondary btn-block" href={`/admin?${nextPage.toString()}`}>Load more</a> : null}
      {offset > 0 ? (
        <a className="btn btn-ghost btn-block" href={previousPage.toString() ? `/admin?${previousPage.toString()}` : "/admin"}>Previous</a>
      ) : null}
      <OfficeCreateTrip drivers={drivers} trucks={trucks} />
    </Shell>
  );
}
