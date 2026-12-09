import { AdminLogin } from "@/components/AdminLogin";
import { AdminTripEditor } from "@/components/AdminTripEditor";
import { OfficeNav } from "@/components/OfficeNav";
import { Shell } from "@/components/Shell";
import { SignOutButton } from "@/components/SignOutButton";
import { adminPasswordConfigured, getSession } from "@/lib/auth";
import { getTrip, listDrivers, listTrucks } from "@/lib/data";
import { isUuid } from "@/lib/http";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminTripPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (session?.role !== "admin") return <AdminLogin configured={adminPasswordConfigured()} />;
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [trip, drivers, trucks] = await Promise.all([getTrip(id), listDrivers(), listTrucks(false)]);
  if (!trip) notFound();
  return (
    <Shell wide title="Trip" subtitle={`${trip.driverName} · Truck ${trip.truckNumber}`} action={<SignOutButton to="/admin" />}>
      <OfficeNav current="trips" />
      <a className="btn btn-ghost btn-block" href="/admin">All trips</a>
      <AdminTripEditor trip={trip} drivers={drivers} trucks={trucks} />
    </Shell>
  );
}
