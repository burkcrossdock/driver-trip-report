"use client";

import { useState } from "react";
import { LOCATION_LOOKUP, LOCATION_UNSUPPORTED, geolocationMessage, readDevicePosition } from "@/lib/location";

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
      setMessage(LOCATION_UNSUPPORTED);
      return;
    }
    setBusy(true);
    try {
      const position = await readDevicePosition(navigator.geolocation);
      const response = await fetch(
        `/api/geo/reverse?lat=${encodeURIComponent(String(position.coords.latitude))}&lon=${encodeURIComponent(String(position.coords.longitude))}`,
        { credentials: "same-origin" },
      );
      const data = (await response.json().catch(() => ({}))) as { city?: string; state?: string };
      if (!response.ok || !data.city || !data.state) {
        setMessage(LOCATION_LOOKUP);
        return;
      }
      onPlace({ city: data.city, state: data.state });
    } catch (error) {
      setMessage(geolocationMessage(error));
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
