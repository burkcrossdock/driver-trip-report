"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { DEFAULT_PAY_RATE } from "@/lib/constants";
import { normalizePhone } from "@/lib/phone";
import type { DriverRow } from "@/lib/types";

export function DriversManager({ drivers }: { drivers: DriverRow[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [rate, setRate] = useState(String(DEFAULT_PAY_RATE));
  const [pin, setPin] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function createDriver(event: FormEvent) {
    event.preventDefault();
    if (pin && !/^\d{4}$/.test(pin)) {
      setError("A new PIN must be 4 digits, or leave it blank.");
      return;
    }
    if (phone.trim() && !normalizePhone(phone)) {
      setError("Enter a 10-digit cell phone number.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/drivers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, payRate: Number(rate), pin: pin || undefined, phone }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "That driver was not added.");
        return;
      }
      setName("");
      setPin("");
      setPhone("");
      setRate(String(DEFAULT_PAY_RATE));
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <form className="card" onSubmit={(event) => void createDriver(event)}>
        <h2 className="card-title">Add a driver</h2>
        <label className="field">
          <span className="label">Name</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="field">
          <span className="label">Pay rate per mile</span>
          <input className="input" inputMode="decimal" value={rate} onChange={(event) => setRate(event.target.value)} />
        </label>
        <label className="field">
          <span className="label">Cell phone</span>
          <input className="input" type="tel" inputMode="numeric" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(214) 555-0199" />
        </label>
        <label className="field">
          <span className="label">PIN, optional for now</span>
          <input className="input" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value)} placeholder="4 digits" />
        </label>
        {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Saving…" : "Add driver"}</button>
      </form>
      {drivers.map((driver) => (
        <DriverCard
          key={`${driver.id}:${driver.name}:${driver.phone}:${driver.payRate}:${driver.active}:${driver.hasPin}:${driver.lockedUntil}`}
          driver={driver}
          duplicate={Boolean(driver.active && driver.phone && drivers.some((other) => other.id !== driver.id && other.active && other.phone === driver.phone))}
        />
      ))}
    </div>
  );
}

function DriverCard({ driver, duplicate }: { driver: DriverRow; duplicate: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(driver.name);
  const [rate, setRate] = useState(String(driver.payRate));
  const [phone, setPhone] = useState(driver.phone ?? "");
  const [pin, setPin] = useState("");
  const [active, setActive] = useState(driver.active);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");

  async function save(unlock = false) {
    if (pin && !/^\d{4}$/.test(pin)) {
      setError("A new PIN must be 4 digits, or leave it blank.");
      return;
    }
    if (phone.trim() && !normalizePhone(phone)) {
      setError("Enter a 10-digit cell phone number.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const response = await fetch(`/api/admin/drivers/${driver.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name,
          payRate: Number(rate),
          active,
          phone,
          pin: pin || undefined,
          unlock,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "That did not save.");
        return;
      }
      setPin("");
      setSaved("Saved.");
      router.refresh();
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={(event) => { event.preventDefault(); void save(false); }}>
      <label className="field">
        <span className="label">Name</span>
        <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="field">
        <span className="label">Pay rate per mile</span>
        <input className="input" inputMode="decimal" value={rate} onChange={(event) => setRate(event.target.value)} />
      </label>
      <label className="field">
        <span className="label">Cell phone</span>
        <input className="input" type="tel" inputMode="numeric" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(214) 555-0199" />
      </label>
      {!driver.phone ? <p className="badge badge-paid">No phone — cannot sign in</p> : null}
      {duplicate ? <p className="badge badge-paid">Duplicate phone</p> : null}
      <label className="field">
        <span className="label">New PIN</span>
        <input className="input" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(event) => setPin(event.target.value)} placeholder={driver.hasPin ? "PIN is set" : "No PIN yet"} />
      </label>
      <label className="check">
        <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
        Active
      </label>
      <p className="muted">
        {driver.hasPin ? "PIN is set." : "No PIN yet, so this driver cannot sign in."}
        {driver.lockedUntil ? " Sign-in is locked for a few minutes." : ""}
      </p>
      {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
      {saved ? <p className="banner banner-ok">{saved}</p> : null}
      <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Saving…" : "Save driver"}</button>
      {driver.lockedUntil ? (
        <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={() => void save(true)}>
          Unlock sign-in
        </button>
      ) : null}
    </form>
  );
}
