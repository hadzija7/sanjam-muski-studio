#!/usr/bin/env node
// Lists the Cal.com event types for an API key and prints a CAL_BARBERS value to copy.
// Usage: CAL_API_KEY=cal_live_xxx npm run cal:event-types -- "Sanja"   (Node 22.18+)

import { SERVICES } from "../src/data/studio.ts";

const key = process.env.CAL_API_KEY;
const base = (process.env.CAL_API_URL || "https://api.cal.com/v2").replace(/\/$/, "");
const barberName = process.argv[2] || process.env.CAL_BARBER_NAME || "Sanja";

if (!key) {
  console.error("Postavite CAL_API_KEY (Cal.com → Settings → Developer → API Keys).");
  process.exit(1);
}

async function call(path, version) {
  const res = await fetch(`${base}${path}`, {
    headers: { Authorization: `Bearer ${key}`, ...(version ? { "cal-api-version": version } : {}) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(json)}`);
  return json.data;
}

const me = await call("/me");
const types = await call(`/event-types?username=${encodeURIComponent(me.username)}`, "2024-06-14");

console.log(`\nCal.com nalog: ${me.username} (${me.email})\n`);
for (const t of types) console.log(`  ${String(t.id).padEnd(10)} ${t.slug.padEnd(24)} ${t.lengthInMinutes ?? "?"} min  ${t.title}`);

const SITE_SLUGS = Object.fromEntries(SERVICES.map((s) => [s.id, s.calSlug]));
const eventTypes = {};
for (const [serviceId, slug] of Object.entries(SITE_SLUGS)) {
  const match = types.find((t) => t.slug === slug);
  if (match) eventTypes[serviceId] = match.id;
}
const missing = Object.keys(SITE_SLUGS).filter((s) => !eventTypes[s]);

console.log("\nPredlog za CAL_BARBERS:\n");
console.log(JSON.stringify([{ name: barberName, apiKeyEnv: "CAL_API_KEY", eventTypes }]));
if (missing.length) {
  console.log(`\nNedostaju tipovi termina (slug) za: ${missing.map((s) => `${s} → "${SITE_SLUGS[s]}"`).join(", ")}`);
}
