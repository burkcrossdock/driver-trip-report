import { TripScreen } from "@/components/TripScreen";
import { getSession } from "@/lib/auth";
import { getTrip, listDriverOptions } from "@/lib/data";
import { driverCanAccess } from "@/lib/team";
import { driverView } from "@/lib/driver-view";
import { isUuid } from "@/lib/http";
import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const trip = await getTrip(id);
  if (!trip) notFound();
  if (session.role === "admin") redirect(`/admin/trips/${id}`);
  if (!driverCanAccess(trip, session.driverId)) notFound();
  const people = await listDriverOptions();
  return <TripScreen trip={driverView(trip)} viewerId={session.driverId} teammates={people.filter((person) => person.id !== trip.driverId)} />;
}
