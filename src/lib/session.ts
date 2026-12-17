/**
 * Sessions: a small signed cookie, no session table.
 *
 * The cookie holds the user id, role, display name and an expiry, plus an HMAC-SHA256
 * signature made with SESSION_SECRET. Anyone can read it but no one can change it (a
 * customer can't turn themselves into an admin) without the secret. It is HTTP-only
 * (JavaScript can't read it), SameSite=Lax (not sent on cross-site posts) and Secure
 * in production. Sessions last 8 hours.
 *
 * The database still has the final say: every query runs as a low-privilege role with
 * row-level security, so even a stolen cookie only reaches that one user's rows.
 */
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "./mock-data";

export type Session = { userId: number; role: Role; name: string; exp: number };

const COOKIE = "midas_session";
const MAX_AGE_S = 8 * 60 * 60;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 random characters (see .env.example).");
  return s;
}

const sign = (data: string) => crypto.createHmac("sha256", secret()).update(data).digest("base64url");

export async function createSession(s: Omit<Session, "exp">) {
  const payload = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + MAX_AGE_S * 1000 })).toString("base64url");
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_S,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  // Constant-time comparison, so the signature can't be guessed byte by byte.
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    return s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** For pages and actions: the session for one of the given roles, or back to the login page. */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!roles.includes(s.role)) redirect(homeFor(s.role));
  return s;
}

export const homeFor = (role: Role) => (role === "admin" ? "/admin" : role === "cashier" ? "/cashier" : "/dashboard");
