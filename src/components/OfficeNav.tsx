export function OfficeNav({
  current,
  exportHref,
}: {
  current: "trips" | "drivers" | "trucks";
  exportHref?: string;
}) {
  return (
    <nav className="nav-row" aria-label="Office">
      <a href="/admin" aria-current={current === "trips" ? "page" : undefined}>Trips</a>
      <a href="/admin/drivers" aria-current={current === "drivers" ? "page" : undefined}>Drivers</a>
      <a href="/admin/trucks" aria-current={current === "trucks" ? "page" : undefined}>Trucks</a>
      {exportHref ? <a href={exportHref}>CSV</a> : null}
    </nav>
  );
}
