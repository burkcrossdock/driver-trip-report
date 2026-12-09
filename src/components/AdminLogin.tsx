"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "./Shell";

export function AdminLogin({ configured }: { configured: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Wrong password.");
        return;
      }
      setPassword("");
      router.refresh();
    } catch {
      setError("Couldn't sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Office" subtitle="Roadrunner USA">
      <section className="card">
        <h2 className="card-title">Office sign-in</h2>
        {configured ? (
          <form className="stack" onSubmit={(event) => void submit(event)}>
            <label className="field">
              <span className="label">Password</span>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            {error ? <p className="banner banner-error" role="alert">{error}</p> : null}
            <button className="btn btn-primary btn-block" disabled={busy || password.length === 0}>
              {busy ? "Checking…" : "Sign in"}
            </button>
          </form>
        ) : (
          <p>Office sign-in needs the ADMIN_PASSWORD secret. Set it for this app, then reload this page.</p>
        )}
      </section>
      <p><a href="/">Driver sign-in</a></p>
    </Shell>
  );
}
