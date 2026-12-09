"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "./Shell";

type Driver = { id: string; name: string };

export function LoginScreen({ drivers }: { drivers: Driver[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [driver, setDriver] = useState<Driver | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter((item) => item.name.toLowerCase().includes(q));
  }, [drivers, query]);

  async function submit(nextPin: string) {
    if (!driver || nextPin.length !== 4 || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/driver", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ driverId: driver.id, pin: nextPin }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setPin("");
        setError(data.error || "Wrong PIN.");
        return;
      }
      router.refresh();
    } catch {
      setError("Couldn't reach the office. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function press(digit: string) {
    if (busy) return;
    const next = (pin + digit).slice(0, 4);
    setPin(next);
    if (next.length === 4) void submit(next);
  }

  return (
    <Shell title="Driver Trip Report" subtitle="Southern California and Dallas">
      {driver ? (
        <section className="card">
          <p className="kicker">PIN</p>
          <h2 className="card-title">{driver.name}</h2>
          <p className="muted">Enter the 4-digit PIN Dan gave you.</p>
          <div className="pin-dots" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => (
              <span key={index} className={index < pin.length ? "pin-dot on" : "pin-dot"} />
            ))}
          </div>
          {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
          <div className="pin-grid">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
              <button key={digit} type="button" className="pin-key" onClick={() => press(digit)} disabled={busy}>
                {digit}
              </button>
            ))}
            <button type="button" className="pin-key" onClick={() => setPin("")} disabled={busy}>
              Clear
            </button>
            <button type="button" className="pin-key" onClick={() => press("0")} disabled={busy}>
              0
            </button>
            <button type="button" className="pin-key" onClick={() => setPin((value) => value.slice(0, -1))} disabled={busy}>
              ⌫
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-block"
            onClick={() => {
              setDriver(null);
              setPin("");
              setError("");
            }}
          >
            Not {driver.name}
          </button>
        </section>
      ) : (
        <section className="stack">
          <div className="sticky-search">
            <label className="field">
              <span className="label">Find your name</span>
              <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Start typing" autoComplete="off" />
            </label>
          </div>
          {drivers.length === 0 ? <p className="banner banner-error">No drivers are on the list yet.</p> : null}
          <div className="name-list">
            {matches.map((item) => (
              <button key={item.id} type="button" className="name-btn" onClick={() => setDriver(item)}>
                {item.name}
              </button>
            ))}
            {matches.length === 0 ? <p className="muted">No name matches. Try the first name.</p> : null}
          </div>
        </section>
      )}
      <a className="btn btn-ghost btn-block" href="/admin">Office sign-in</a>
    </Shell>
  );
}
