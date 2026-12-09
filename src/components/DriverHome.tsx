"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { todayInput, prettyDate, formatMiles } from "@/lib/dates";
import { compressImage } from "@/lib/compress";
import type { DriverTrip, TruckRow } from "@/lib/types";
import { Shell } from "./Shell";
import { SignOutButton } from "./SignOutButton";

export function DriverHome({
  driverName,
  trucks,
  openTrip,
  lastClosed,
  justClosed,
}: {
  driverName: string;
  trucks: TruckRow[];
  openTrip: DriverTrip | null;
  lastClosed: DriverTrip | null;
  justClosed: boolean;
}) {
  const router = useRouter();
  const [truckId, setTruckId] = useState("");
  const [startDate, setStartDate] = useState(todayInput());
  const [miles, setMiles] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const compressed = await compressImage(file);
      setPhoto(compressed.base64);
      setPhotoNote(`Photo ready (${Math.max(1, Math.round(compressed.bytes / 1024))} KB)`);
    } catch (reason) {
      setPhoto(null);
      setPhotoNote("");
      setError(reason instanceof Error ? reason.message : "Couldn't read that photo.");
    }
  }

  async function startTrip() {
    setError("");
    if (!truckId) {
      setError("Pick a truck.");
      return;
    }
    if (!/^\d{1,7}$/.test(miles.trim())) {
      setError("Enter the starting miles.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/trips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          truckId,
          startDate,
          startOdometer: Number(miles.trim()),
          startPhoto: photo,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; trip?: { id: string } };
      if (!response.ok || !data.trip) {
        setError(data.error || "The trip did not start. Try again.");
        return;
      }
      router.push(`/trip/${data.trip.id}`);
      router.refresh();
    } catch {
      setError("Couldn't reach the office. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title={driverName} subtitle="Your trip" action={<SignOutButton />}>
      {justClosed ? <p className="banner banner-ok">Trip sent to Dan. This one is locked.</p> : null}
      {openTrip ? (
        <section className="card">
          <p className="kicker">Open trip</p>
          <h2 className="card-title">Truck {openTrip.truckNumber}</h2>
          <p>Started {prettyDate(openTrip.startDate)}</p>
          <p>Start miles {formatMiles(openTrip.startOdometer)}</p>
          <p>{openTrip.stops.length} stop{openTrip.stops.length === 1 ? "" : "s"}</p>
          <a className="btn btn-primary btn-block" href={`/trip/${openTrip.id}`}>Continue trip</a>
        </section>
      ) : (
        <section className="card">
          <p className="kicker">New trip</p>
          <h2 className="card-title">Start trip</h2>
          {trucks.length === 0 ? <p className="banner banner-error">No trucks are active. Call the office.</p> : null}
          <div className="truck-grid">
            {trucks.map((truck) => (
              <button
                key={truck.id}
                type="button"
                className={truckId === truck.id ? "choice choice-on" : "choice"}
                onClick={() => setTruckId(truck.id)}
                aria-pressed={truckId === truck.id}
              >
                {truck.number}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="label">Start date</span>
            <input className="input" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label className="field">
            <span className="label">Starting miles</span>
            <input className="input" inputMode="numeric" value={miles} onChange={(event) => setMiles(event.target.value)} placeholder="Odometer" />
          </label>
          <div className="field">
            <span className="label">Odometer photo, if you have it</span>
            <label className="btn btn-secondary btn-block file-label">
              Take photo or choose one
              <input className="file-input" type="file" accept="image/*" onChange={(event) => void onPhoto(event.target.files?.[0])} />
            </label>
            {photoNote ? <p className="muted">{photoNote}</p> : null}
            {photo ? <div className="preview"><img src={`data:image/jpeg;base64,${photo}`} alt="Starting odometer" /></div> : null}
          </div>
          {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
          <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={() => void startTrip()}>
            {busy ? "Starting…" : "Start trip"}
          </button>
        </section>
      )}
      {lastClosed ? (
        <section className="card">
          <p className="kicker">Last trip</p>
          <h2 className="card-title">Truck {lastClosed.truckNumber}</h2>
          <p>
            {prettyDate(lastClosed.startDate)}
            {lastClosed.endDate ? ` – ${prettyDate(lastClosed.endDate)}` : ""}
          </p>
          <p className="muted">Closed. You can look, but not change it.</p>
          <a className="btn btn-secondary btn-block" href={`/trip/${lastClosed.id}`}>View trip</a>
        </section>
      ) : null}
    </Shell>
  );
}
