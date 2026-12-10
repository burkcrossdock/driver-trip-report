"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { Shell } from "./Shell";

const GENERIC = "Check your phone number and PIN.";
const PHONE_ERROR = "Enter a 10-digit cell phone number.";

export function LoginScreen() {
  const router = useRouter();
  const phoneInput = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"phone" | "pin">("phone");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ready = normalizePhone(phone) != null;

  useEffect(() => {
    if (window.location.hash === "#pin") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
    const onPop = () => {
      setStep(window.location.hash === "#pin" ? "pin" : "phone");
      setPin("");
      setError("");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (step === "phone") phoneInput.current?.focus();
  }, [step]);

  function continueToPin() {
    if (!normalizePhone(phone)) {
      setPhoneError(PHONE_ERROR);
      return;
    }
    setPhoneError("");
    setError("");
    setPin("");
    if (window.location.hash !== "#pin") {
      window.history.pushState({ loginStep: "pin" }, "", `${window.location.pathname}${window.location.search}#pin`);
    }
    setStep("pin");
  }

  function changePhone() {
    setPin("");
    setError("");
    if (window.location.hash === "#pin") {
      window.history.back();
      return;
    }
    setStep("phone");
  }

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
      setPin("");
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
    <Shell title="Driver Trip Report" className="page-login">
      <section className="card">
        {step === "phone" ? (
          <form
            className="stack"
            onSubmit={(event) => {
              event.preventDefault();
              continueToPin();
            }}
          >
            <label className="field">
              <span className="label">Cell phone</span>
              <input
                ref={phoneInput}
                className="input"
                type="tel"
                inputMode="numeric"
                enterKeyHint="next"
                autoComplete="tel"
                autoFocus
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (normalizePhone(event.target.value)) setPhoneError("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    continueToPin();
                  }
                }}
                placeholder="(214) 555-0199"
              />
            </label>
            {!ready ? (
              phoneError ? (
                <p className="banner banner-error" role="alert">{PHONE_ERROR}</p>
              ) : (
                <p className="muted">{PHONE_ERROR}</p>
              )
            ) : null}
            <button className="btn btn-primary btn-block" type="submit" disabled={!ready || busy}>
              Next
            </button>
          </form>
        ) : (
          <>
            <div className="split">
              <p className="phone-shown">{formatPhone(phone)}</p>
              <button type="button" className="text-btn" onClick={changePhone}>Change</button>
            </div>
            <p className="pin-prompt">
              <span className="kicker">PIN</span>
              <span className="muted"> — Enter the 4-digit PIN from the office.</span>
            </p>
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
          </>
        )}
      </section>
      {step === "phone" ? <a className="btn btn-ghost btn-block" href="/admin">Office sign-in</a> : null}
    </Shell>
  );
}
