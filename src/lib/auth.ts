import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";
import { csrfBlocked, json } from "./http";

const COOKIE = "rr_session";

export type Session =
  | { role: "driver"; sessionId: string; driverId: string; driverName: string }
  | { role: "admin"; sessionId: string };

type SessionRow = {
  id: string;
  role: string;
  driver_id: string | null;
  driver_name: string | null;
  active: boolean | null;
};

export function adminPasswordConfigured(): boolean {
  return (process.env.ADMIN_PASSWORD ?? "").length > 0;
}

export function apiKeyConfigured(): boolean {
  return (process.env.ADMIN_API_KEY ?? "").length > 0;
}

export function secretsMatch(expected: string, presented: string): boolean {
  const a = createHash("sha256").update(expected).digest();
  const b = createHash("sha256").update(presented).digest();
  return timingSafeEqual(a, b);
}

export function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => {
    scrypt(pin, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(`scrypt$${salt.toString("base64")}$${(key as Buffer).toString("base64")}`);
    });
  });
}

export function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return Promise.resolve(false);
  const salt = Buffer.from(saltB64, "base64");
  const expected = Buffer.from(hashB64, "base64");
  return new Promise((resolve, reject) => {
    scrypt(pin, salt, expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else {
        const actual = key as Buffer;
        resolve(actual.length === expected.length && timingSafeEqual(actual, expected));
      }
    });
  });
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(role: "driver" | "admin", driverId: string | null): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expiresSql = role === "driver" ? "now() + interval '60 days'" : "now() + interval '14 days'";
  await sql(
    `insert into sessions (id, token_hash, role, driver_id, expires_at)
     values ($1, $2, $3, $4, ${expiresSql})`,
    [crypto.randomUUID(), tokenHash(token), role, driverId],
  );
  await sql(`delete from sessions where expires_at < now()`);
  if (driverId) {
    await sql(
      `delete from sessions where id in (
         select id from sessions where driver_id = $1 order by created_at desc offset 5
       )`,
      [driverId],
    );
  } else {
    await sql(
      `delete from sessions where id in (
         select id from sessions where role = 'admin' order by created_at desc offset 5
       )`,
    );
  }
  return token;
}

export async function deleteSession(sessionId: string) {
  await sql(`delete from sessions where id = $1`, [sessionId]);
}

async function sessionFromToken(token: string): Promise<Session | null> {
  if (!token || token.length > 200) return null;
  const rows = await sql<SessionRow>(
    `select s.id::text as id, s.role, s.driver_id::text as driver_id, d.name as driver_name, d.active
     from sessions s
     left join drivers d on d.id = s.driver_id
     where s.token_hash = $1 and s.expires_at > now()`,
    [tokenHash(token)],
  );
  const row = rows[0];
  if (!row) return null;
  if (row.role === "admin") return { role: "admin", sessionId: row.id };
  if (row.role === "driver" && row.driver_id && row.driver_name && row.active) {
    return { role: "driver", sessionId: row.id, driverId: row.driver_id, driverName: row.driver_name };
  }
  await sql(`delete from sessions where id = $1`, [row.id]);
  return null;
}

function readCookie(header: string): string | null {
  for (const part of header.split(/;\s*/)) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index) === COOKIE) {
      try {
        return decodeURIComponent(part.slice(index + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function cookieSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded === "https") return true;
  if (forwarded === "http") return false;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function sessionCookie(token: string, maxAge: number, request: Request): string {
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export function clearSessionCookie(request: Request): string {
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

export async function sessionFromRequest(request: Request): Promise<Session | null> {
  const token = readCookie(request.headers.get("cookie") ?? "");
  if (!token) return null;
  return sessionFromToken(token);
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  return sessionFromToken(token);
}

export async function requireDriver(request: Request): Promise<Extract<Session, { role: "driver" }> | Response> {
  const blocked = csrfBlocked(request);
  if (blocked) return blocked;
  const session = await sessionFromRequest(request);
  if (!session) return json({ error: "Sign in again." }, 401);
  if (session.role !== "driver") return json({ error: "Drivers only." }, 403);
  return session;
}

/** Missing sign-in and a driver session are both refused on office routes. */
export function officeOnlyStatus(session: { role: string } | null): 401 | null {
  if (!session || session.role !== "admin") return 401;
  return null;
}

export async function requireAdmin(request: Request): Promise<Extract<Session, { role: "admin" }> | Response> {
  const blocked = csrfBlocked(request);
  if (blocked) return blocked;
  const session = await sessionFromRequest(request);
  if (officeOnlyStatus(session)) return json({ error: "Office sign-in required." }, 401);
  return session as Extract<Session, { role: "admin" }>;
}

export function presentedApiKey(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return (request.headers.get("x-api-key") ?? "").trim();
}
