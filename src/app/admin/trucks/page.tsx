import { AdminLogin } from "@/components/AdminLogin";
import { OfficeNav } from "@/components/OfficeNav";
import { Shell } from "@/components/Shell";
import { SignOutButton } from "@/components/SignOutButton";
import { TrucksManager } from "@/components/TrucksManager";
import { adminPasswordConfigured, getSession } from "@/lib/auth";
import { listTrucks } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function TrucksPage() {
  const session = await getSession();
  if (session?.role !== "admin") return <AdminLogin configured={adminPasswordConfigured()} />;
  const trucks = await listTrucks(false);
  return (
    <Shell wide title="Trucks" subtitle="Turn a truck off when it is out of service" action={<SignOutButton to="/admin" />}>
      <OfficeNav current="trucks" />
      <TrucksManager trucks={trucks} />
    </Shell>
  );
}
