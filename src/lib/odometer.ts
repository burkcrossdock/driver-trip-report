/** Keep digits and commas so a mileage field can show 800,000. */
export function odometerInput(value: string): string {
  return value.replace(/[^\d,]/g, "");
}

/** Whole miles after commas and spaces are removed, or null when it is not 1 to 7 digits. */
export function readOdometer(value: string): number | null {
  const digits = value.replace(/[,\s]/g, "");
  if (!/^\d{1,7}$/.test(digits)) return null;
  return Number(digits);
}
