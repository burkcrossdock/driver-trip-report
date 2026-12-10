"use client";

import { useState } from "react";

const FAILED = "Couldn't find your location — type it in";

export function UseLocationButton({
  disabled,
  onPlace,
}: {
  disabled?: boolean;
  onPlace: (place: { city: string; state: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function locate() {
    setMessage("");
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage("This phone can't share location — type the city.");
      return;
    }
    setBusy(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 60_000,
        });
      });
      const response = await fetch(
        `/api/geo/reverse?lat=${encodeURIComponent(String(position.coords.latitude))}&lon=${encodeURIComponent(String(position.coords.longitude))}`,
      );
      const data = (await response.json().catch(() => ({}))) as { city?: string; state?: string };
      if (!response.ok || !data.city || !data.state) {
        setMessage(FAILED);
        return;
      }
      onPlace({ city: data.city, state: data.state });
    } catch (error) {
      const denied = typeof error === "object" && error != null && "code" in error && (error as { code: number }).code === 1;
      setMessage(denied ? "Location is turned off — type the city." : FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="location-action">
      <button type="button" className="btn btn-secondary btn-location" onClick={() => void locate()} disabled={disabled || busy} aria-busy={busy}>
        {busy ? <span className="spinner" aria-hidden="true" /> : null}
        {busy ? "Finding location…" : "📍 Use current location"}
      </button>
      {message ? <p className="banner banner-error" role="alert">{message}</p> : null}
    </div>
  );
}
