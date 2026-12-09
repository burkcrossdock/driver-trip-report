import { TripScreen } from "@/components/TripScreen";
import { getSession } from "@/lib/auth";
import { getTrip } from "@/lib/data";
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
  if (trip.driverId !== session.driverId) notFound();
  return <TripScreen trip={driverView(trip)} />;
}
