import { AdminLogin } from "@/components/AdminLogin";
import { DriversManager } from "@/components/DriversManager";
import { OfficeNav } from "@/components/OfficeNav";
import { Shell } from "@/components/Shell";
import { SignOutButton } from "@/components/SignOutButton";
import { adminPasswordConfigured, getSession } from "@/lib/auth";
import { listDrivers } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function DriversPage() {
  const session = await getSession();
  if (session?.role !== "admin") return <AdminLogin configured={adminPasswordConfigured()} />;
  const drivers = await listDrivers();
  return (
    <Shell wide title="Drivers" subtitle="Names, PINs, and pay rates" action={<SignOutButton to="/admin" />}>
      <OfficeNav current="drivers" />
      <p className="muted">The driver list starts empty. Add each driver here, with a pay rate and a 4-digit PIN. PINs are saved as a hash. Leave the PIN blank on a later save to keep the current one. A driver with no PIN cannot sign in.</p>
      <DriversManager drivers={drivers} />
    </Shell>
  );
}
