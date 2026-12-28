import { openingHours, timeToMinutes, utcToZoned, minutesToTime } from "../../shared/time";
import type { Appointment } from "../../shared/types";

export interface FreeGap {
  start: string;
  end: string;
  minutes: number;
}

const GRID_MIN = 30;

/** Free stretches in a barber's day, aligned to the half-hour grid used for booking. */
export function freeGaps(
  appointments: Appointment[],
  date: string,
  timeZone: string,
  nowMs: number,
  minMinutes = 20,
): FreeGap[] {
  const hours = openingHours(date);
  if (!hours) return [];
  const close = timeToMinutes(hours.close);
  let cursor = timeToMinutes(hours.open);

  const now = utcToZoned(nowMs, timeZone);
  if (now.date > date) return [];
  if (now.date === date) {
    const nowMin = timeToMinutes(now.time);
    cursor = Math.max(cursor, Math.ceil(nowMin / GRID_MIN) * GRID_MIN);
  }

  const busy = appointments
    .filter((a) => a.status !== "cancelled")
    .map((a) => ({
      start: timeToMinutes(utcToZoned(a.start, timeZone).time),
      end: timeToMinutes(utcToZoned(a.end, timeZone).time) || 24 * 60,
    }))
    .sort((a, b) => a.start - b.start);

  const gaps: FreeGap[] = [];
  const push = (from: number, to: number) => {
    const start = Math.ceil(from / GRID_MIN) * GRID_MIN;
    const end = Math.min(to, close);
    if (end - start >= minMinutes) gaps.push({ start: minutesToTime(start), end: minutesToTime(end), minutes: end - start });
  };

  for (const b of busy) {
    if (b.start > cursor) push(cursor, b.start);
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < close) push(cursor, close);
  return gaps;
}

export function localTime(iso: string, timeZone: string): string {
  return utcToZoned(iso, timeZone).time;
}

export function localDate(iso: string, timeZone: string): string {
  return utcToZoned(iso, timeZone).date;
}
