import { loadShopConfig, type ShopConfig } from "../config.js";
import type { Env } from "../env.js";
import { CalStore } from "./cal.js";
import { MockStore } from "./mock.js";
import type { AppointmentStore } from "./types.js";

let cached: { key: string; store: AppointmentStore } | null = null;

/** One store per warm function instance, so the Cal.com event-type cache and demo data survive between requests. */
export function storeFor(config: ShopConfig): AppointmentStore {
  const key = JSON.stringify(config);
  if (cached?.key === key) return cached.store;
  const store = config.mode === "cal" ? new CalStore(config) : new MockStore(config.barbers, config.timeZone);
  cached = { key, store };
  return store;
}

export function resolveStore(env: Env): { config: ShopConfig; store: AppointmentStore } {
  const config = loadShopConfig(env);
  return { config, store: storeFor(config) };
}
