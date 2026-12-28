export const SHOP_TIME_ZONE = "Europe/Belgrade";

const WEEKDAYS = ["Nedelja", "Ponedeljak", "Utorak", "Sreda", "Četvrtak", "Petak", "Subota"];
const WEEKDAYS_SHORT = ["Ned", "Pon", "Uto", "Sre", "Čet", "Pet", "Sub"];
const MONTHS = [
  "januar",
  "februar",
  "mart",
  "april",
  "maj",
  "jun",
  "jul",
  "avgust",
  "septembar",
  "oktobar",
  "novembar",
  "decembar",
];

const pad = (n: number) => String(n).padStart(2, "0");

function parseIsoDate(dateIso: string): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) throw new Error(`Invalid date: ${dateIso}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = parseIsoDate(value);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function addDays(dateIso: string, days: number): string {
  const [y, m, d] = parseIsoDate(dateIso);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(dateIso: string): number {
  const [y, m, d] = parseIsoDate(dateIso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function startOfWeek(dateIso: string): string {
  const wd = weekdayOf(dateIso);
  return addDays(dateIso, wd === 0 ? -6 : 1 - wd);
}

export function daysBetween(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = parseIsoDate(fromIso);
  const [y2, m2, d2] = parseIsoDate(toIso);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

interface ZonedParts {
  date: string;
  time: string;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

function zonedFields(epochMs: number, timeZone: string) {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(new Date(epochMs))) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return out as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

export function utcToZoned(iso: string | number | Date, timeZone = SHOP_TIME_ZONE): ZonedParts {
  const ms = typeof iso === "number" ? iso : new Date(iso).getTime();
  const f = zonedFields(ms, timeZone);
  return { date: `${f.year}-${pad(f.month)}-${pad(f.day)}`, time: `${pad(f.hour)}:${pad(f.minute)}` };
}

function offsetMs(epochMs: number, timeZone: string): number {
  const f = zonedFields(epochMs, timeZone);
  const asUtc = Date.UTC(f.year, f.month - 1, f.day, f.hour, f.minute, f.second);
  return asUtc - Math.floor(epochMs / 1000) * 1000;
}

/** Wall-clock time in `timeZone` → UTC ISO string (DST-safe). */
export function zonedToUtc(dateIso: string, time: string, timeZone = SHOP_TIME_ZONE): string {
  const [y, m, d] = parseIsoDate(dateIso);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let guess = wall - offsetMs(wall, timeZone);
  const second = wall - offsetMs(guess, timeZone);
  if (second !== guess) guess = second;
  return new Date(guess).toISOString();
}

export function todayIso(timeZone = SHOP_TIME_ZONE, now: number = Date.now()): string {
  return utcToZoned(now, timeZone).date;
}

export function formatDayLong(dateIso: string): string {
  const [, m, d] = parseIsoDate(dateIso);
  return `${WEEKDAYS[weekdayOf(dateIso)]}, ${d}. ${MONTHS[m - 1]}`;
}

export function formatDayShort(dateIso: string): string {
  const [, m, d] = parseIsoDate(dateIso);
  return `${WEEKDAYS_SHORT[weekdayOf(dateIso)]} ${d}.${m}.`;
}

export function weekdayShort(dateIso: string): string {
  return WEEKDAYS_SHORT[weekdayOf(dateIso)];
}

export function dayOfMonth(dateIso: string): number {
  return parseIsoDate(dateIso)[2];
}

export function formatRange(fromIso: string, toIso: string): string {
  const [, m1, d1] = parseIsoDate(fromIso);
  const [, m2, d2] = parseIsoDate(toIso);
  return m1 === m2 ? `${d1}.–${d2}. ${MONTHS[m2 - 1]}` : `${d1}. ${MONTHS[m1 - 1]} – ${d2}. ${MONTHS[m2 - 1]}`;
}

/** Opening hours of the shop (Mon–Fri 09–19, Sat 09–14, Sun closed). */
export function openingHours(dateIso: string): { open: string; close: string } | null {
  const wd = weekdayOf(dateIso);
  if (wd === 0) return null;
  return wd === 6 ? { open: "09:00", close: "14:00" } : { open: "09:00", close: "19:00" };
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(min: number): string {
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}
