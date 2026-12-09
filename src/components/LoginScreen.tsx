"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "./Shell";

const GENERIC = "Check your phone number and PIN.";

export function LoginScreen() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(nextPin: string) {
    if (nextPin.length !== 4 || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/driver", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone, pin: nextPin }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setPin("");
        const message = data.error ?? "";
        setError(message.startsWith(GENERIC) ? message : GENERIC);
        return;
      }
      router.refresh();
    } catch {
      setError(GENERIC);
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
    <Shell title="Driver Trip Report">
      <section className="card">
        <label className="field">
          <span className="label">Cell phone</span>
          <input
            className="input"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="(214) 555-0199"
          />
        </label>
        <p className="kicker">PIN</p>
        <p className="muted">Enter the 4-digit PIN from the office.</p>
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
          <button type="button" className="pin-key" onClick={() => setPin("")} disabled={busy}>Clear</button>
          <button type="button" className="pin-key" onClick={() => press("0")} disabled={busy}>0</button>
          <button type="button" className="pin-key" onClick={() => setPin((value) => value.slice(0, -1))} disabled={busy}>⌫</button>
        </div>
      </section>
      <a className="btn btn-ghost btn-block" href="/admin">Office sign-in</a>
    </Shell>
  );
}
