"use client";

import { useEffect, useMemo, useState } from "react";
import { QUICK_STOPS } from "@/lib/constants";
import { searchCities } from "@/lib/cities";
import { nowLocalInput } from "@/lib/dates";
import { stopTypeLabel, type StopKind } from "@/lib/pay";
import { US_STATES } from "@/lib/states";
import { UseLocationButton } from "./UseLocationButton";

const STOP_TYPES = ["pickup", "delivery", "parking", "repair_shop", "home"] as const;

function isListedStop(value: string): value is StopKind {
  return (STOP_TYPES as readonly string[]).includes(value);
}

export type StopDraft = {
  city: string;
  state: string;
  stopType: StopKind;
  occurredLocal: string;
  payOverride?: number | null;
};

export function StopForm({
  initial,
  submitLabel,
  busy,
  error,
  onSubmit,
  showLocation = false,
  allowPayOverride = false,
}: {
  initial: { city: string; state: string; stopType: "" | StopKind; occurredLocal: string; payOverride?: number | null };
  submitLabel: string;
  busy: boolean;
  error: string;
  onSubmit: (value: StopDraft) => Promise<void>;
  showLocation?: boolean;
  allowPayOverride?: boolean;
}) {
  const [when, setWhen] = useState(initial.occurredLocal || nowLocalInput());
  const [stopType, setStopType] = useState(initial.stopType);
  const [city, setCity] = useState(initial.city);
  const [state, setState] = useState(initial.state);
  const [query, setQuery] = useState("");
  const [customState, setCustomState] = useState("CA");
  const [cities, setCities] = useState<string[]>([]);
  const [cityNote, setCityNote] = useState("");
  const [customPay, setCustomPay] = useState(initial.payOverride == null ? "" : String(initial.payOverride));
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let cancel = false;
    fetch("/cities.json")
      .then((response) => response.json())
      .then((rows: string[]) => {
        if (!cancel) setCities(rows);
      })
      .catch(() => {
        if (!cancel) setCityNote("City list didn't load. Type the city and pick the state.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  const hits = useMemo(() => searchCities(cities, query), [cities, query]);
  const picked = city && state ? `${city}, ${state}` : "";

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        if (!city || !state || !isListedStop(stopType)) return;
        const draft: StopDraft = { city, state, stopType, occurredLocal: when };
        if (allowPayOverride) {
          const trimmed = customPay.trim();
          if (trimmed) {
            const parsed = Number(trimmed.replace(/[$,\s]/g, ""));
            if (!Number.isFinite(parsed) || parsed < 0) {
              setFormError("Enter a stop pay of $0 or more, or leave it blank.");
              return;
            }
            draft.payOverride = Math.round(parsed * 100) / 100;
          } else {
            draft.payOverride = null;
          }
        }
        setFormError("");
        void onSubmit(draft);
      }}
    >
      <label className="field">
        <span className="label">When</span>
        <input className="input" type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} required />
      </label>
      <div className="field">
        <span className="label">Stop type</span>
        <div className="type-grid">
          {STOP_TYPES.map((kind) => (
            <button
              key={kind}
              type="button"
              className={stopType === kind ? "choice choice-on" : "choice"}
              aria-pressed={stopType === kind}
              onClick={() => setStopType(kind)}
            >
              {stopTypeLabel(kind)}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Regular stops</span>
        <div className="quick-grid">
          {QUICK_STOPS.map((stop) => (
            <button
              key={stop.label}
              type="button"
              className={city === stop.city && state === stop.state ? "choice choice-on" : "choice"}
              onClick={() => {
                setCity(stop.city);
                setState(stop.state);
              }}
            >
              {stop.label}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span className="label">Or find a city</span>
        <div className="location-row">
          <input className="input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Type a city" autoComplete="off" />
          {showLocation ? (
            <UseLocationButton
              disabled={busy}
              onPlace={(place) => {
                setCity(place.city);
                setState(place.state);
                setCustomState(place.state);
                setQuery("");
              }}
            />
          ) : null}
        </div>
      </div>
      {cityNote ? <p className="muted">{cityNote}</p> : null}
      {hits.length > 0 ? (
        <div className="results">
          {hits.map((hit) => (
            <button
              key={`${hit.city}|${hit.state}`}
              type="button"
              className="result-btn"
              onClick={() => {
                setCity(hit.city);
                setState(hit.state);
                setQuery("");
              }}
            >
              {hit.city}, {hit.state}
            </button>
          ))}
        </div>
      ) : null}
      <div className="card">
        <p className="label">Not in the list?</p>
        <label className="field">
          <span className="label">State</span>
          <select className="select" value={customState} onChange={(event) => setCustomState(event.target.value)}>
            {US_STATES.map((item) => (
              <option key={item.code} value={item.code}>{item.code} — {item.name}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn btn-secondary btn-block"
          onClick={() => {
            const typed = query.trim().replace(/\s+/g, " ");
            if (typed.length < 2) return;
            setCity(typed);
            setState(customState);
            setQuery("");
          }}
        >
          Use this city and state
        </button>
      </div>
      <p className={picked ? "banner banner-ok" : "muted"}>{picked ? `Stop: ${picked}` : "Pick a city."}</p>
      {allowPayOverride ? (
        <label className="field">
          <span className="label">Custom pay ($)</span>
          <input className="input" inputMode="decimal" value={customPay} placeholder="Leave blank for default" onChange={(event) => setCustomPay(event.target.value)} />
          <span className="muted">Leave blank for default</span>
        </label>
      ) : null}
      {formError || error ? <p className="banner banner-error" role="alert">{formError || error}</p> : null}
      <button className="btn btn-primary btn-block" type="submit" disabled={busy || !picked || !stopType}>
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
