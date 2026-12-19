"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { todayInput, prettyDate, formatMiles } from "@/lib/dates";
import { compressImage } from "@/lib/compress";
import { readOdometer } from "@/lib/odometer";
import { useStartMiles } from "@/lib/use-start-miles";
import { formatMoney } from "@/lib/pay";
import type { DriverTrip, DriverTripSummary, TruckRow } from "@/lib/types";
import { Shell } from "./Shell";
import { SignOutButton } from "./SignOutButton";
import { TeamFields } from "./TeamFields";

export function DriverHome({
  driverId,
  driverName,
  teammates,
  trucks,
  openTrip,
  trips,
  justClosed,
}: {
  driverId: string;
  driverName: string;
  teammates: { id: string; name: string }[];
  trucks: TruckRow[];
  openTrip: DriverTrip | null;
  trips: DriverTripSummary[];
  justClosed: boolean;
}) {
  const router = useRouter();
  const [truckId, setTruckId] = useState("");
  const [startDate, setStartDate] = useState(todayInput());
  const { miles, note: milesNote, onMiles } = useStartMiles(trucks, truckId);
  const [photo, setPhoto] = useState<string | null>(null);
  const [isTeam, setIsTeam] = useState(false);
  const [coDriverId, setCoDriverId] = useState("");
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
    const startOdometer = readOdometer(miles);
    if (startOdometer == null) {
      setError("Enter the starting miles.");
      return;
    }
    if (isTeam && !coDriverId) {
      setError("Pick a co-driver.");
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
          startOdometer,
          startPhoto: photo,
          isTeam,
          coDriverId: isTeam ? coDriverId : null,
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
          {openTrip.isTeam ? <p className="badge badge-park">Team: {openTrip.driverName} & {openTrip.coDriverName}</p> : null}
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
          <TeamFields
            isTeam={isTeam}
            onTeam={setIsTeam}
            coDriverId={coDriverId}
            onCoDriver={setCoDriverId}
            teammates={teammates}
            driverId={driverId}
            driverName={driverName}
          />
          <label className="field">
            <span className="label">Starting miles</span>
            <input className="input" type="text" inputMode="numeric" value={miles} onChange={(event) => onMiles(event.target.value)} placeholder="Odometer" />
            {milesNote ? <span className="muted">{milesNote}</span> : null}
          </label>
          <div className="field">
            <span className="label">Odometer photo (optional)</span>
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
      <section className="stack">
        <h2 className="card-title">My trips</h2>
        {trips.length === 0 ? <p className="muted">No trips yet.</p> : null}
        {trips.map((trip) => (
          <a key={trip.id} className="card" href={`/trip/${trip.id}`}>
            <div className="split">
              <strong>Truck {trip.truckNumber}{trip.isTeam ? ` · Team ${trip.coDriverName ?? ""}` : ""}</strong>
              <span className={trip.payStatus === "paid" ? "badge badge-paid-trip" : trip.payStatus === "open" ? "badge badge-open" : "badge badge-closed"}>
                {trip.payStatus === "open" ? "Open" : trip.payStatus === "paid" ? "Paid" : "Submitted"}
              </span>
            </div>
            <p>
              {prettyDate(trip.startDate)}
              {trip.endDate ? ` – ${prettyDate(trip.endDate)}` : ""}
            </p>
            {trip.payStatus === "paid" && trip.totalPay != null ? <p>{formatMoney(trip.totalPay)}</p> : null}
          </a>
        ))}
      </section>
    </Shell>
  );
}
