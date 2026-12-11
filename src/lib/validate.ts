import { RECEIPT_CATEGORIES, type ReceiptCategory } from "./constants";
import { HttpError } from "./http";
import { readOdometer } from "./odometer";
import { normalizePhone } from "./phone";
import { normalizeState } from "./states";

const CATEGORIES = new Set<string>(RECEIPT_CATEGORIES.map((category) => category.id));

export function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "That request was not valid.");
  }
  return value as Record<string, unknown>;
}

export function parsePin(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) {
    throw new HttpError(400, "PIN must be 4 digits.");
  }
  return value;
}

export function parseOptionalPhone(value: unknown): string | null {
  if (value == null || (typeof value === "string" && value.trim() === "")) return null;
  if (typeof value !== "string") throw new HttpError(400, "Enter a 10-digit cell phone number.");
  const phone = normalizePhone(value);
  if (!phone) throw new HttpError(400, "Enter a 10-digit cell phone number.");
  return phone;
}

export function parsePersonName(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "Enter a name.");
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new HttpError(400, "Enter a name.");
  if (!/^[\p{L}\p{M}\p{N} .'-]+$/u.test(name)) {
    throw new HttpError(400, "Use letters and numbers in the name.");
  }
  return name;
}

export function parseTruckNumber(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "Enter a truck number.");
  const number = value.trim();
  if (!/^[A-Za-z0-9-]{2,10}$/.test(number)) {
    throw new HttpError(400, "Truck number should be 2 to 10 letters or digits.");
  }
  return number;
}

export function parseRate(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 5) {
    throw new HttpError(400, "Enter a pay rate from 0 to 5.");
  }
  return Math.round(n * 10000) / 10000;
}

export function parseOdometer(value: unknown, label: string): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 9_999_999) return value;
  if (typeof value === "string") {
    const miles = readOdometer(value);
    if (miles != null) return miles;
  }
  throw new HttpError(400, `Enter whole miles for ${label}.`);
}

export function parseDate(value: unknown, label: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `Enter ${label}.`);
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new HttpError(400, `Enter a real date for ${label}.`);
  }
  if (year < 2020 || year > 2100) throw new HttpError(400, `Enter a real date for ${label}.`);
  return value;
}

export function parseLocalDateTime(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new HttpError(400, "Enter a date and time.");
  }
  parseDate(value.slice(0, 10), "the stop date");
  const hour = Number(value.slice(11, 13));
  const minute = Number(value.slice(14, 16));
  if (hour > 23 || minute > 59) throw new HttpError(400, "Enter a date and time.");
  return value;
}

export function parseCity(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "Enter a city.");
  const city = value.trim().replace(/\s+/g, " ");
  if (city.length < 2 || city.length > 80) throw new HttpError(400, "Enter a city.");
  if (!/^[\p{L}\p{M}\p{N} .'-]+$/u.test(city)) throw new HttpError(400, "Enter a city.");
  return city;
}

export function parseState(value: unknown): string {
  const state = normalizeState(typeof value === "string" ? value : "");
  if (!state) throw new HttpError(400, "Pick a state.");
  return state;
}

/** Blank clears a stop pay override. Otherwise a non-negative dollar amount. */
export function parseStopPayOverride(value: unknown): number | null {
  if (value == null || value === "") return null;
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  const parsed = Number(raw.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100_000) {
    throw new HttpError(400, "Enter a stop pay of $0 or more.");
  }
  return Math.round(parsed * 100) / 100;
}

export function driverStopFields<T extends { payOverride?: unknown }>(stop: T): Omit<T, "payOverride"> {
  const { payOverride: _ignored, ...rest } = stop;
  return rest;
}

export function parseStopType(value: unknown): "pickup" | "delivery" | "parking" | "repair_shop" | "home" {
  if (value === "pickup" || value === "delivery" || value === "parking" || value === "repair_shop" || value === "home") return value;
  throw new HttpError(400, "Choose Pickup, Delivery, Parking, Repair Shop, or Home.");
}

export function parseNotes(value: unknown): string {
  if (value == null || value === "") return "";
  if (typeof value !== "string") throw new HttpError(400, "Notes must be text.");
  const notes = value.trim();
  if (notes.length > 2000) throw new HttpError(400, "Notes are too long. Keep them under 2000 characters.");
  return notes;
}

export function parseMoney(value: unknown, label: string): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 100_000) {
    throw new HttpError(400, `Enter a dollar amount for ${label}.`);
  }
  return Math.round(n * 100) / 100;
}

/** Signed adjustment amount. Strips $ and commas, so -$400 and -1,200 are accepted. */
export function parseAdjustmentAmount(value: unknown): number {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
  const parsed = Number(raw.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(parsed) || parsed === 0 || parsed < -100_000 || parsed > 100_000) {
    throw new HttpError(400, "Enter an adjustment amount other than zero. Use a minus for a deduction.");
  }
  return Math.round(parsed * 100) / 100;
}

export function parseOptionalMoney(value: unknown, label: string): number | null {
  if (value == null || value === "") return null;
  return parseMoney(value, label);
}

export function parseOptionalInt(value: unknown, label: string, max: number): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > max) {
    throw new HttpError(400, `${label} must be a whole number from 0 to ${max}.`);
  }
  return n;
}

export function parseCategory(value: unknown): ReceiptCategory {
  if (typeof value === "string" && CATEGORIES.has(value)) return value as ReceiptCategory;
  throw new HttpError(400, "Pick a receipt type.");
}

export function parsePhoto(value: unknown, label: string, required: boolean): Buffer | null {
  if (value == null || value === "") {
    if (required) throw new HttpError(400, `${label} is required.`);
    return null;
  }
  if (typeof value !== "string") throw new HttpError(400, `${label} could not be read.`);
  const cleaned = value.replace(/^data:image\/jpeg;base64,/, "").replace(/\s/g, "");
  if (cleaned.length > 800_000) throw new HttpError(400, `${label} is too big. Retake it a little closer.`);
  const buffer = Buffer.from(cleaned, "base64");
  if (buffer.length < 80 || buffer.length > 550_000) {
    throw new HttpError(400, `${label} is too big. Retake it a little closer.`);
  }
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    throw new HttpError(400, `${label} must be a photo.`);
  }
  return buffer;
}

export function parsePaidVia(value: unknown): "ACH" | "Zelle" | null {
  if (value == null || value === "") return null;
  if (value === "ACH" || value === "Zelle") return value;
  throw new HttpError(400, "Choose ACH or Zelle.");
}
