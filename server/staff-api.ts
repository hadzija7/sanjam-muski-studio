import { normalizePhone } from "../shared/phone.js";
import { STAFF_SERVICES, findService } from "../shared/services.js";
import { daysBetween, isIsoDate, isTime, todayIso, zonedToUtc } from "../shared/time.js";
import type { ApiErrorBody, AppointmentInput, SessionResponse, StaffConfig } from "../shared/types.js";
import {
  SESSION_COOKIE,
  checkPassword,
  clearFailedLogins,
  clearSessionCookie,
  createSessionToken,
  isLoginThrottled,
  parseCookies,
  passwordSetup,
  recordFailedLogin,
  sessionCookie,
  verifySessionToken,
} from "./auth.js";
import type { ShopConfig } from "./config.js";
import type { Env } from "./env.js";
import { StaffError } from "./errors.js";
import { resolveStore } from "./store/index.js";
import type { AppointmentStore, NormalizedInput } from "./store/types.js";

export interface StaffApiDeps {
  env: Env;
  resolve?: (env: Env) => { config: ShopConfig; store: AppointmentStore };
  now?: () => number;
}

const MAX_RANGE_DAYS = 42;
const MAX_DAYS_AHEAD = 366;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

function errorResponse(err: StaffError): Response {
  const body: ApiErrorBody = { error: err.code, message: err.message };
  return json(err.status, body);
}

function routeOf(url: URL): string[] {
  const fromQuery = url.searchParams.get("path");
  const raw = fromQuery ?? url.pathname.replace(/^\/api\/staff\/?/, "");
  return raw.split("/").filter(Boolean).map(decodeURIComponent);
}

function isSecure(request: Request, url: URL): boolean {
  return url.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}

function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "local";
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new StaffError("invalid", "Neispravan zahtev.");
  }
  try {
    const body = (await request.json()) as unknown;
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error();
    return body as Record<string, unknown>;
  } catch {
    throw new StaffError("invalid", "Neispravan zahtev.");
  }
}

function text(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  return typeof value === "string" ? value.trim() : "";
}

export function normalizeInput(
  body: Record<string, unknown>,
  config: ShopConfig,
  now: number,
  currentStart?: string,
): NormalizedInput {
  const input: AppointmentInput = {
    barberId: text(body, "barberId"),
    serviceId: text(body, "serviceId"),
    date: text(body, "date"),
    time: text(body, "time"),
    name: text(body, "name").replace(/\s+/g, " "),
    phone: text(body, "phone"),
    email: text(body, "email") || undefined,
    note: text(body, "note") || undefined,
  };
  if (!config.barbers.some((b) => b.id === input.barberId)) throw new StaffError("invalid", "Izaberite frizera.");
  if (!findService(input.serviceId)) throw new StaffError("invalid", "Izaberite uslugu.");
  if (!isIsoDate(input.date)) throw new StaffError("invalid", "Izaberite dan.");
  if (!isTime(input.time)) throw new StaffError("invalid", "Izaberite vreme.");
  if (input.name.length < 2 || input.name.length > 80) throw new StaffError("invalid", "Unesite ime klijenta.");
  const phone = normalizePhone(input.phone);
  if (!phone) throw new StaffError("invalid", "Broj telefona nije ispravan (npr. 062 123 4567).");
  if (input.email && !EMAIL_PATTERN.test(input.email)) throw new StaffError("invalid", "Email adresa nije ispravna.");
  if (input.note && input.note.length > 300) throw new StaffError("invalid", "Napomena je predugačka.");

  const startUtc = zonedToUtc(input.date, input.time, config.timeZone);
  const startMs = new Date(startUtc).getTime();
  const keepsStart = currentStart !== undefined && new Date(currentStart).getTime() === startMs;
  if (!keepsStart && startMs < now - 5 * 60_000) throw new StaffError("invalid", "Izabrano vreme je već prošlo.");
  if (daysBetween(todayIso(config.timeZone, now), input.date) > MAX_DAYS_AHEAD) {
    throw new StaffError("invalid", "Datum je predaleko u budućnosti.");
  }
  return { ...input, phone, startUtc };
}

async function staffConfig(config: ShopConfig, store: AppointmentStore): Promise<StaffConfig> {
  return {
    mode: config.mode,
    timeZone: config.timeZone,
    barbers: await store.barbers(),
    services: STAFF_SERVICES.map(({ id, name, durationMin }) => ({ id, name, durationMin })),
  };
}

export async function handleStaffRequest(request: Request, deps: StaffApiDeps): Promise<Response> {
  const { env } = deps;
  const now = deps.now ?? Date.now;
  const url = new URL(request.url);
  const route = routeOf(url);
  const method = request.method.toUpperCase();
  const secure = isSecure(request, url);
  const setup = passwordSetup(env);

  try {
    const [head, uid, action] = route;

    if (head === "login" && method === "POST") {
      if (setup.kind === "disabled") {
        throw new StaffError("login_disabled", "Prijava nije podešena. Vlasnik treba da postavi STAFF_PASSWORD.");
      }
      const ip = clientIp(request);
      if (isLoginThrottled(ip, now())) {
        throw new StaffError("rate_limited", "Previše pokušaja. Sačekajte 10 minuta pa pokušajte ponovo.");
      }
      const body = await readJson(request);
      if (!checkPassword(setup, text(body, "password"))) {
        recordFailedLogin(ip, now());
        await new Promise((r) => setTimeout(r, 400));
        throw new StaffError("unauthorized", "Pogrešna lozinka.");
      }
      clearFailedLogins(ip);
      return json(200, { ok: true }, { "Set-Cookie": sessionCookie(createSessionToken(env, setup.password, now()), secure) });
    }

    if (head === "logout" && method === "POST") {
      return json(200, { ok: true }, { "Set-Cookie": clearSessionCookie(secure) });
    }

    const authed = verifySessionToken(env, parseCookies(request.headers.get("cookie"))[SESSION_COOKIE], now());

    if (head === "session" && method === "GET") {
      const body: SessionResponse = { authenticated: authed };
      if (setup.kind === "disabled") body.loginDisabled = true;
      if (setup.kind === "demo") body.demoPassword = setup.password;
      if (authed) {
        const { config, store } = (deps.resolve ?? resolveStore)(env);
        body.config = await staffConfig(config, store);
      }
      return json(200, body);
    }

    if (!authed) throw new StaffError("unauthorized", "Prijavite se ponovo.");
    const { config, store } = (deps.resolve ?? resolveStore)(env);

    if (head === "appointments" && !uid && method === "GET") {
      const from = url.searchParams.get("from") ?? "";
      const to = url.searchParams.get("to") ?? from;
      if (!isIsoDate(from) || !isIsoDate(to) || to < from || daysBetween(from, to) > MAX_RANGE_DAYS) {
        throw new StaffError("invalid", "Neispravan period.");
      }
      return json(200, { appointments: await store.list({ from, to }) });
    }

    if (head === "slots" && method === "GET") {
      const barberId = url.searchParams.get("barberId") ?? "";
      const serviceId = url.searchParams.get("serviceId") ?? "";
      const date = url.searchParams.get("date") ?? "";
      if (!isIsoDate(date) || !barberId || !findService(serviceId)) throw new StaffError("invalid", "Neispravan upit.");
      if (date < todayIso(config.timeZone, now())) return json(200, { slots: [] });
      const slots = await store.slots({
        barberId,
        serviceId,
        date,
        excludeUid: url.searchParams.get("excludeUid") || undefined,
      });
      return json(200, { slots });
    }

    if (head === "appointments" && !uid && method === "POST") {
      const input = normalizeInput(await readJson(request), config, now());
      return json(201, { appointment: await store.create(input) });
    }

    if (head === "appointments" && uid && !action && method === "PATCH") {
      const body = await readJson(request);
      const currentBarberId = text(body, "currentBarberId") || text(body, "barberId");
      const input = normalizeInput(body, config, now(), text(body, "currentStart") || undefined);
      return json(200, { appointment: await store.update(uid, currentBarberId, input) });
    }

    if (head === "appointments" && uid && action === "cancel" && method === "POST") {
      const body = await readJson(request);
      await store.cancel(uid, text(body, "barberId"), text(body, "reason") || "Otkazano telefonom (osoblje)");
      return json(200, { ok: true });
    }

    if (head === "appointments" && uid && action === "no-show" && method === "POST") {
      const body = await readJson(request);
      return json(200, { appointment: await store.setNoShow(uid, text(body, "barberId"), body.noShow !== false) });
    }

    throw new StaffError("not_found", "Nepostojeća putanja.");
  } catch (err) {
    if (err instanceof StaffError) {
      if (err.code === "upstream") console.error("[staff-api]", err.message);
      return errorResponse(err);
    }
    console.error("[staff-api] unexpected error", err);
    const message = err instanceof Error && /CAL_BARBERS|API key/i.test(err.message) ? `Greška u podešavanju: ${err.message}` : "Neočekivana greška.";
    return json(500, { error: "upstream", message } satisfies ApiErrorBody);
  }
}
