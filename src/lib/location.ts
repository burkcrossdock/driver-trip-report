export const LOCATION_OFF = "Location is turned off — type the city.";
export const LOCATION_FIX = "This phone couldn't get a location fix — type the city.";
export const LOCATION_SLOW = "Location is taking too long — type the city.";
export const LOCATION_UNSUPPORTED = "This phone can't share location — type the city.";
export const LOCATION_LOOKUP = "Couldn't find your location — type it in";

export function geolocationCode(error: unknown): number {
  if (typeof error === "object" && error != null && "code" in error) {
    const code = Number((error as { code: unknown }).code);
    return Number.isInteger(code) ? code : 0;
  }
  return 0;
}

/** Accurate wording for a GeolocationPositionError. Code 1, 2, and 3 are not a lookup failure. */
export function geolocationMessage(error: unknown): string {
  const code = geolocationCode(error);
  if (code === 1) return LOCATION_OFF;
  if (code === 2) return LOCATION_FIX;
  if (code === 3) return LOCATION_SLOW;
  return LOCATION_LOOKUP;
}

/** High accuracy first. A denied prompt is not retried. A timeout or a missing fix tries a cached coarse position. */
export function readDevicePosition(geo: Geolocation): Promise<GeolocationPosition> {
  const once = (options: PositionOptions) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      geo.getCurrentPosition(resolve, reject, options);
    });
  return once({ enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }).catch((error: unknown) => {
    if (geolocationCode(error) === 1) throw error;
    return once({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60 * 1000 });
  });
}
