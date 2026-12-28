import { SHOP_TIME_ZONE } from "../shared/time.js";
import type { StaffMode } from "../shared/types.js";
import type { Env } from "./env.js";

export interface BarberConfig {
  id: string;
  name: string;
  /** Cal.com API key that owns this barber's event types. */
  apiKey: string;
  /** Explicit service id → Cal.com event type id. Missing services are matched by slug. */
  eventTypes: Record<string, number>;
}

export interface ShopConfig {
  mode: StaffMode;
  timeZone: string;
  calApiUrl: string;
  barbers: BarberConfig[];
}

interface RawBarber {
  id?: unknown;
  name?: unknown;
  apiKeyEnv?: unknown;
  eventTypes?: unknown;
}

export const MOCK_BARBERS: BarberConfig[] = [
  { id: "sanja", name: "Sanja", apiKey: "", eventTypes: {} },
  { id: "marko", name: "Marko", apiKey: "", eventTypes: {} },
];

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "dj")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseEventTypes(raw: unknown, barberName: string): Record<string, number> {
  if (raw === undefined) return {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`CAL_BARBERS: "eventTypes" for ${barberName} must be an object`);
  }
  const out: Record<string, number> = {};
  for (const [serviceId, value] of Object.entries(raw)) {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(`CAL_BARBERS: event type for "${serviceId}" (${barberName}) must be a number`);
    }
    out[serviceId] = id;
  }
  return out;
}

/**
 * Reads the shop setup from env vars:
 * - CAL_API_KEY (+ optional CAL_BARBER_NAME) for a single barber, or
 * - CAL_BARBERS='[{"name":"Sanja","apiKeyEnv":"CAL_API_KEY","eventTypes":{"musko-sisanje":123}}]'
 * Without any Cal.com key the app runs in mock (demo) mode.
 */
export function loadShopConfig(env: Env): ShopConfig {
  const timeZone = env.SHOP_TIME_ZONE?.trim() || SHOP_TIME_ZONE;
  const calApiUrl = (env.CAL_API_URL?.trim() || "https://api.cal.com/v2").replace(/\/$/, "");
  const rawBarbers = env.CAL_BARBERS?.trim();

  if (rawBarbers) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBarbers);
    } catch {
      throw new Error("CAL_BARBERS is not valid JSON");
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("CAL_BARBERS must be a non-empty JSON array");
    }
    const seen = new Set<string>();
    const barbers = (parsed as RawBarber[]).map((b, i) => {
      const name = typeof b.name === "string" ? b.name.trim() : "";
      if (!name) throw new Error(`CAL_BARBERS[${i}] is missing "name"`);
      const id = typeof b.id === "string" && b.id.trim() ? slugify(b.id) : slugify(name);
      if (seen.has(id)) throw new Error(`CAL_BARBERS: duplicate barber id "${id}"`);
      seen.add(id);
      const keyEnv = typeof b.apiKeyEnv === "string" && b.apiKeyEnv.trim() ? b.apiKeyEnv.trim() : "CAL_API_KEY";
      const apiKey = env[keyEnv]?.trim() ?? "";
      return { id, name, apiKey, eventTypes: parseEventTypes(b.eventTypes, name) };
    });
    const withKey = barbers.filter((b) => b.apiKey);
    if (withKey.length === 0) return { mode: "mock", timeZone, calApiUrl, barbers };
    const missing = barbers.filter((b) => !b.apiKey);
    if (missing.length > 0) {
      throw new Error(`Missing Cal.com API key for: ${missing.map((b) => b.name).join(", ")}`);
    }
    return { mode: "cal", timeZone, calApiUrl, barbers };
  }

  const apiKey = env.CAL_API_KEY?.trim() ?? "";
  if (!apiKey) return { mode: "mock", timeZone, calApiUrl, barbers: MOCK_BARBERS };
  const name = env.CAL_BARBER_NAME?.trim() || "Sanja";
  return {
    mode: "cal",
    timeZone,
    calApiUrl,
    barbers: [{ id: slugify(name) || "frizer", name, apiKey, eventTypes: {} }],
  };
}
