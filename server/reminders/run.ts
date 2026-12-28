import { SHOP } from "../../shared/services.js";
import { addDays, formatDayLong, todayIso, utcToZoned } from "../../shared/time.js";
import type { Appointment } from "../../shared/types.js";
import type { ShopConfig } from "../config.js";
import type { Env } from "../env.js";
import type { AppointmentStore } from "../store/types.js";
import {
  emailConfigured,
  phoneChannels,
  sendEmail,
  sendSms,
  sendWhatsApp,
  type FetchLike,
  type ReminderChannel,
  type ReminderMessage,
} from "./channels.js";

export interface ReminderLogEntry {
  uid: string;
  offsetHours: number;
  channel: ReminderChannel;
  to: string;
  status: "sent" | "dry_run" | "failed" | "duplicate";
  error?: string;
}

export interface ReminderReport {
  checked: number;
  dedup: "upstash" | "window";
  windowMinutes: number;
  results: ReminderLogEntry[];
}

export interface RunRemindersOptions {
  env: Env;
  config: ShopConfig;
  store: AppointmentStore;
  now?: number;
  fetchImpl?: FetchLike;
  dryRun?: boolean;
}

export function reminderOffsets(env: Env): number[] {
  const raw = env.REMINDER_OFFSETS_HOURS?.trim() || "24,2";
  const offsets = raw
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((v) => Number.isFinite(v) && v > 0 && v <= 72);
  return [...new Set(offsets)].sort((a, b) => b - a);
}

function windowMinutes(env: Env): number {
  const n = Number(env.REMINDER_WINDOW_MINUTES);
  return Number.isFinite(n) && n >= 5 && n <= 120 ? n : 15;
}

/** Records "already sent" in Upstash Redis so a delayed or repeated cron run never double-sends. */
class UpstashDedup {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: FetchLike,
  ) {}

  async claim(key: string): Promise<boolean> {
    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["SET", key, "1", "NX", "EX", String(4 * 86_400)]),
    });
    if (!res.ok) throw new Error(`Upstash ${res.status}`);
    const json = (await res.json()) as { result?: unknown };
    return json.result === "OK";
  }

  async release(key: string): Promise<void> {
    await this.fetchImpl(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(["DEL", key]),
    }).catch(() => undefined);
  }
}

function dayLabel(dateIso: string, today: string): string {
  if (dateIso === today) return "danas";
  if (dateIso === addDays(today, 1)) return "sutra";
  return formatDayLong(dateIso).toLowerCase();
}

export function buildMessage(appt: Appointment, barberName: string, timeZone: string, now: number): ReminderMessage {
  const local = utcToZoned(appt.start, timeZone);
  const label = dayLabel(local.date, todayIso(timeZone, now));
  const firstName = appt.name.split(" ")[0] || appt.name;
  return {
    name: firstName,
    dayLabel: label,
    time: local.time,
    service: appt.serviceName,
    barber: barberName,
    text:
      `Poštovani ${firstName}, podsećamo vas na termin ${label} u ${local.time} (${appt.serviceName}, frizer ${barberName}). ` +
      `${SHOP.name}, ${SHOP.address}. Ako ne možete da dođete, javite nam se na ${SHOP.phoneDisplay}.`,
  };
}

/**
 * Sends reminders for bookings whose reminder time (start − offset) fell within the
 * last window. Run it on a schedule at least as often as REMINDER_WINDOW_MINUTES.
 */
export async function runReminders(opts: RunRemindersOptions): Promise<ReminderReport> {
  const { env, config, store } = opts;
  const now = opts.now ?? Date.now();
  const fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
  const offsets = reminderOffsets(env);
  const window = windowMinutes(env);
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const dedup = upstashUrl && upstashToken ? new UpstashDedup(upstashUrl, upstashToken, fetchImpl) : null;
  // With a dedup store, a late cron run can still catch up safely.
  const catchUpMs = (dedup ? Math.max(window, 90) : window) * 60_000;

  const today = todayIso(config.timeZone, now);
  const maxDays = Math.ceil(Math.max(...offsets, 1) / 24) + 1;
  const appointments = await store.list({ from: today, to: addDays(today, maxDays) });
  const barberNames = new Map(config.barbers.map((b) => [b.id, b.name]));
  const phoneOrder = phoneChannels(env);
  const results: ReminderLogEntry[] = [];

  for (const appt of appointments) {
    if (appt.status !== "confirmed" && appt.status !== "pending") continue;
    const startMs = new Date(appt.start).getTime();
    if (startMs <= now) continue;
    const offset = offsets.find((h) => {
      const due = startMs - h * 3_600_000;
      return now >= due && now < due + catchUpMs;
    });
    if (offset === undefined) continue;

    const msg = buildMessage(appt, barberNames.get(appt.barberId) ?? "", config.timeZone, now);
    const targets: { channel: ReminderChannel | ReminderChannel[]; to: string }[] = [];
    if (appt.email && emailConfigured(env)) targets.push({ channel: "email", to: appt.email });
    if (appt.phone && phoneOrder.length) targets.push({ channel: phoneOrder, to: appt.phone });

    for (const target of targets) {
      const chain = Array.isArray(target.channel) ? target.channel : [target.channel];
      const key = `podsetnik:${appt.uid}:${appt.start}:${offset}:${chain[0] === "email" ? "email" : "phone"}`;
      if (opts.dryRun) {
        results.push({ uid: appt.uid, offsetHours: offset, channel: chain[0], to: target.to, status: "dry_run" });
        continue;
      }
      if (dedup && !(await dedup.claim(key))) {
        results.push({ uid: appt.uid, offsetHours: offset, channel: chain[0], to: target.to, status: "duplicate" });
        continue;
      }
      let delivered = false;
      for (const channel of chain) {
        try {
          if (channel === "email") await sendEmail(env, fetchImpl, target.to, `Podsetnik: termin ${msg.dayLabel} u ${msg.time}`, msg.text);
          else if (channel === "whatsapp") await sendWhatsApp(env, fetchImpl, target.to, msg);
          else await sendSms(env, fetchImpl, target.to, msg.text);
          results.push({ uid: appt.uid, offsetHours: offset, channel, to: target.to, status: "sent" });
          delivered = true;
          break;
        } catch (err) {
          results.push({
            uid: appt.uid,
            offsetHours: offset,
            channel,
            to: target.to,
            status: "failed",
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      if (!delivered && dedup) await dedup.release(key);
    }
  }

  return { checked: appointments.length, dedup: dedup ? "upstash" : "window", windowMinutes: window, results };
}
