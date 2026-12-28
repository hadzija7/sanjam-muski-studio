import { SHOP_TIME_ZONE, utcToZoned } from "../../shared/time";

const CAL_API = "https://api.cal.com/v2";
const SLOTS_VERSION = "2024-09-04";

/** UTC ISO start times, grouped by shop-local YYYY-MM-DD. */
export type DaySlots = Record<string, string[]>;

export interface MergedSlot {
  /** Shop-local "HH:MM" */
  time: string;
  /** UTC ISO start, the value Cal.com's booking page expects in `?slot=` */
  startUtc: string;
  barberIds: string[];
}

export type MergedDays = Record<string, MergedSlot[]>;

export function calBookingUrl(
  username: string,
  slug: string,
  options: { embed?: boolean; startUtc?: string; timeZone?: string } = {},
): string {
  const params = new URLSearchParams();
  if (options.embed) {
    params.set("embed", "true");
    params.set("theme", "dark");
  }
  if (options.startUtc) {
    const local = utcToZoned(options.startUtc, options.timeZone ?? SHOP_TIME_ZONE);
    params.set("month", local.date.slice(0, 7));
    params.set("date", local.date);
    params.set("slot", new Date(options.startUtc).toISOString());
  }
  const query = params.toString();
  return `https://cal.com/${encodeURIComponent(username)}/${encodeURIComponent(slug)}${query ? `?${query}` : ""}`;
}

/** Public Cal.com availability (no API key; the endpoint allows any origin). */
export async function fetchPublicSlots(
  username: string,
  slug: string,
  fromDate: string,
  toDate: string,
  options: { fetchImpl?: typeof fetch; signal?: AbortSignal; timeZone?: string } = {},
): Promise<DaySlots> {
  const timeZone = options.timeZone ?? SHOP_TIME_ZONE;
  const params = new URLSearchParams({ username, eventTypeSlug: slug, start: fromDate, end: toDate, timeZone });
  const res = await (options.fetchImpl ?? fetch)(`${CAL_API}/slots?${params}`, {
    headers: { "cal-api-version": SLOTS_VERSION },
    signal: options.signal,
  });
  if (!res.ok) throw new Error(`Cal.com slots ${res.status}`);
  const body = (await res.json()) as { data?: Record<string, { start: string }[]> };
  const days: DaySlots = {};
  for (const entries of Object.values(body.data ?? {})) {
    for (const entry of entries) {
      const ms = Date.parse(entry.start);
      if (Number.isNaN(ms)) continue;
      const startUtc = new Date(ms).toISOString();
      const { date } = utcToZoned(startUtc, timeZone);
      (days[date] ??= []).push(startUtc);
    }
  }
  return days;
}

export function mergeAvailability(perBarber: { barberId: string; days: DaySlots }[], timeZone = SHOP_TIME_ZONE): MergedDays {
  const merged: Record<string, Map<string, MergedSlot>> = {};
  for (const { barberId, days } of perBarber) {
    for (const [date, starts] of Object.entries(days)) {
      const bucket = (merged[date] ??= new Map());
      for (const startUtc of starts) {
        const slot = bucket.get(startUtc) ?? { time: utcToZoned(startUtc, timeZone).time, startUtc, barberIds: [] };
        if (!slot.barberIds.includes(barberId)) slot.barberIds.push(barberId);
        bucket.set(startUtc, slot);
      }
    }
  }
  const result: MergedDays = {};
  for (const date of Object.keys(merged).sort()) {
    result[date] = [...merged[date].values()].sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  }
  return result;
}

/**
 * Picks who takes an "any barber" booking: the barber with more free time that
 * day (the less busy one); ties alternate by slot so neither always wins.
 */
export function chooseBarber(slot: MergedSlot, perBarber: { barberId: string; days: DaySlots }[], date: string): string {
  const candidates = perBarber.filter((b) => slot.barberIds.includes(b.barberId));
  if (candidates.length === 0) throw new Error("No barber is free at this time");
  const free = (b: { days: DaySlots }) => b.days[date]?.length ?? 0;
  const most = Math.max(...candidates.map(free));
  const leastBusy = candidates.filter((b) => free(b) === most);
  const dayStarts = [...new Set(leastBusy.flatMap((b) => b.days[date] ?? []))].sort();
  const turn = Math.max(0, dayStarts.indexOf(slot.startUtc)) % leastBusy.length;
  return leastBusy[turn].barberId;
}
