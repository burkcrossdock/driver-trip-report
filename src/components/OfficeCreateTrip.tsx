"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { todayInput } from "@/lib/dates";
import { readOdometer } from "@/lib/odometer";
import { useStartMiles } from "@/lib/use-start-miles";
import type { DriverRow, TruckRow } from "@/lib/types";

export function OfficeCreateTrip({ drivers, trucks }: { drivers: DriverRow[]; trucks: TruckRow[] }) {
  const router = useRouter();
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? "");
  const [truckId, setTruckId] = useState(trucks.find((truck) => truck.active)?.id ?? "");
  const [startDate, setStartDate] = useState(todayInput());
  const { miles, note: milesNote, onMiles } = useStartMiles(trucks, truckId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className="btn btn-secondary btn-block" onClick={() => setOpen(true)}>
        + New trip
      </button>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const startOdometer = readOdometer(miles);
    if (startOdometer == null) {
      setError("Enter the starting miles.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/trips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          driverId,
          truckId,
          startDate,
          startOdometer,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; id?: string };
      if (!response.ok || !data.id) {
        setError(data.error || "The trip was not created.");
        return;
      }
      router.push(`/admin/trips/${data.id}`);
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={(event) => void submit(event)}>
      <div className="split">
        <h2 className="card-title">Enter a trip</h2>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Close</button>
      </div>
      <p className="muted">Create a trip for a driver, then add stops and close it here.</p>
      <label className="field">
        <span className="label">Driver</span>
        <select className="select" value={driverId} onChange={(event) => setDriverId(event.target.value)}>
          {drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.name}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="label">Truck</span>
        <select className="select" value={truckId} onChange={(event) => setTruckId(event.target.value)}>
          {trucks.map((truck) => <option key={truck.id} value={truck.id}>{truck.number}{truck.active ? "" : " (off)"}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="label">Start date</span>
        <input className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </label>
      <label className="field">
        <span className="label">Starting miles</span>
        <input className="input" type="text" inputMode="numeric" value={miles} onChange={(event) => onMiles(event.target.value)} required />
        {milesNote ? <span className="muted">{milesNote}</span> : null}
      </label>
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
      <button className="btn btn-primary btn-block" disabled={busy || drivers.length === 0 || trucks.length === 0}>
        {busy ? "Saving…" : "Create trip"}
      </button>
    </form>
  );
}
