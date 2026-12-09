"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { TruckRow } from "@/lib/types";

export function TrucksManager({ trucks }: { trucks: TruckRow[] }) {
  const router = useRouter();
  const [number, setNumber] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function createTruck(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/trucks", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ number }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "That truck was not added.");
        return;
      }
      setNumber("");
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <form className="card" onSubmit={(event) => void createTruck(event)}>
        <h2 className="card-title">Add a truck</h2>
        <label className="field">
          <span className="label">Truck number</span>
          <input className="input" value={number} onChange={(event) => setNumber(event.target.value)} required />
        </label>
        {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Saving…" : "Add truck"}</button>
      </form>
      {trucks.map((truck) => (
        <TruckCard key={`${truck.id}:${truck.number}:${truck.active}`} truck={truck} />
      ))}
    </div>
  );
}

function TruckCard({ truck }: { truck: TruckRow }) {
  const router = useRouter();
  const [number, setNumber] = useState(truck.number);
  const [active, setActive] = useState(truck.active);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trucks/${truck.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ number, active }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "That did not save.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={(event) => void save(event)}>
      <label className="field">
        <span className="label">Truck number</span>
        <input className="input" value={number} onChange={(event) => setNumber(event.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
        Active
      </label>
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Saving…" : "Save truck"}</button>
    </form>
  );
}
