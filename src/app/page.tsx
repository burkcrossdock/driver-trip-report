import { DriverHome } from "@/components/DriverHome";
import { LoginScreen } from "@/components/LoginScreen";
import { getSession } from "@/lib/auth";
import { listActiveDrivers, loadDriverHome } from "@/lib/data";
import { driverTripSummary, driverView } from "@/lib/driver-view";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ closed?: string }>;
}) {
  const params = await searchParams;
  const session = await getSession();
  if (session?.role === "admin") redirect("/admin");
  if (!session) {
    const drivers = await listActiveDrivers();
    return <LoginScreen drivers={drivers} />;
  }
  const home = await loadDriverHome(session.driverId);
  return (
    <DriverHome
      driverName={session.driverName}
      trucks={home.trucks}
      openTrip={home.openTrip ? driverView(home.openTrip) : null}
      trips={home.trips.map(driverTripSummary)}
      justClosed={params.closed === "1"}
    />
  );
}
