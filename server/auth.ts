import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { isProductionDeployment, type Env } from "./env.js";

export const SESSION_COOKIE = "sm_staff";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
export const DEMO_PASSWORD = "demo";

export type PasswordSetup =
  | { kind: "configured"; password: string }
  | { kind: "demo"; password: string }
  | { kind: "disabled" };

/**
 * STAFF_PASSWORD is the shared shop password. Without it, only a deployment
 * that runs on sample data (no Cal.com config, not production) accepts the
 * demo password; anything that could reach real bookings refuses sign-ins.
 */
export function passwordSetup(env: Env): PasswordSetup {
  const password = env.STAFF_PASSWORD?.trim();
  if (password) return { kind: "configured", password };
  if (isProductionDeployment(env) || hasCalConfig(env)) return { kind: "disabled" };
  return { kind: "demo", password: DEMO_PASSWORD };
}

function hasCalConfig(env: Env): boolean {
  return Boolean(env.CAL_BARBERS?.trim() || env.CAL_API_KEY?.trim());
}

function sessionKey(env: Env, password: string): Buffer {
  const secret = env.STAFF_SESSION_SECRET?.trim() || `sm-staff:${password}`;
  return createHash("sha256").update(secret).digest();
}

function sign(payload: string, key: Buffer): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkPassword(setup: PasswordSetup, attempt: string): boolean {
  if (setup.kind === "disabled") return false;
  return safeEqual(setup.password, attempt.trim());
}

export function createSessionToken(env: Env, password: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
  const payload = `v1.${exp}`;
  return `${payload}.${sign(payload, sessionKey(env, password))}`;
}

export function verifySessionToken(env: Env, token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const setup = passwordSetup(env);
  if (setup.kind === "disabled") return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp * 1000 < now) return false;
  const expected = sign(`${parts[0]}.${parts[1]}`, sessionKey(env, setup.password));
  return safeEqual(expected, parts[2]);
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (key) out[key] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export function sessionCookie(token: string, secure: boolean): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    "HttpOnly",
    "SameSite=Strict",
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearSessionCookie(secure: boolean): string {
  return [`${SESSION_COOKIE}=`, "Path=/", "Max-Age=0", "HttpOnly", "SameSite=Strict", secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

const FAILED_WINDOW_MS = 10 * 60_000;
const MAX_FAILED = 10;
const failedAttempts = new Map<string, { count: number; since: number }>();

/** Best-effort, per-instance brute-force throttle for the shared password. */
export function isLoginThrottled(ip: string, now = Date.now()): boolean {
  const entry = failedAttempts.get(ip);
  if (!entry) return false;
  if (now - entry.since > FAILED_WINDOW_MS) {
    failedAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_FAILED;
}

export function recordFailedLogin(ip: string, now = Date.now()): void {
  const entry = failedAttempts.get(ip);
  if (!entry || now - entry.since > FAILED_WINDOW_MS) failedAttempts.set(ip, { count: 1, since: now });
  else entry.count += 1;
}

export function clearFailedLogins(ip: string): void {
  failedAttempts.delete(ip);
}
