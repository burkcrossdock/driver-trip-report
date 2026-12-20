export function todayInput(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Calendar date in Pacific time, for the office adjustment form. */
export function todayInLosAngeles(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** 2026-12-03 -> 12/3, for the adjustment notes line. */
export function monthDay(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!match) return "";
  return `${Number(match[2])}/${Number(match[3])}`;
}

/** 2026-12-03 -> 12/3/26. */
export function monthDayYear(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!match) return "";
  return `${Number(match[2])}/${Number(match[3])}/${match[1].slice(2)}`;
}

export function nowLocalInput(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${todayInput(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function prettyDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function prettyWhen(local: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!match) return local;
  const hour = Number(match[2]);
  const minute = match[3];
  const ampm = hour >= 12 ? "PM" : "AM";
  const hr = hour % 12 || 12;
  return `${prettyDate(match[1])} · ${hr}:${minute} ${ampm}`;
}

export function formatMiles(n: number): string {
  return n.toLocaleString("en-US");
}

/** Comma-formatted odometer, or an em dash when the reading is not in yet. */
export function formatOdometer(value: number | null | undefined): string {
  if (value == null) return "—";
  return formatMiles(value);
}
