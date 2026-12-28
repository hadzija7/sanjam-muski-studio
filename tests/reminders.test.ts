import { describe, expect, it } from "vitest";
import type { Appointment, StaffBarber } from "../shared/types";
import { loadShopConfig, MOCK_BARBERS } from "../server/config";
import { handleRemindersRequest } from "../server/cron-api";
import { toSmsText } from "../server/reminders/channels";
import { runReminders } from "../server/reminders/run";
import type { AppointmentStore } from "../server/store/types";

const NOW = Date.parse("2026-12-28T08:00:00Z"); // 09:00 in Belgrade

function appt(uid: string, startIso: string, overrides: Partial<Appointment> = {}): Appointment {
  return {
    uid,
    barberId: "sanja",
    serviceId: "musko-sisanje",
    serviceName: "Muško šišanje",
    start: startIso,
    end: new Date(Date.parse(startIso) + 30 * 60_000).toISOString(),
    name: "Marko Petrović",
    phone: "+38162419722",
    email: "marko@example.com",
    note: "",
    status: "confirmed",
    source: "phone",
    ...overrides,
  };
}

function staticStore(items: Appointment[]): AppointmentStore {
  const fail = () => Promise.reject(new Error("not used"));
  return {
    barbers: async (): Promise<StaffBarber[]> => [],
    list: async () => items,
    slots: fail,
    create: fail,
    update: fail,
    cancel: fail,
    setNoShow: fail,
  };
}

const config = { ...loadShopConfig({}), barbers: MOCK_BARBERS };

const providers = {
  RESEND_API_KEY: "re_test",
  REMINDER_EMAIL_FROM: "Sanja M <termini@example.com>",
  TWILIO_ACCOUNT_SID: "AC1",
  TWILIO_AUTH_TOKEN: "tok",
  TWILIO_FROM: "SanjaM",
};

function recorder(fail: string[] = []) {
  const sent: { host: string; body: string }[] = [];
  const fetchImpl = async (input: string, init?: RequestInit) => {
    const host = new URL(input).host;
    sent.push({ host, body: String(init?.body ?? "") });
    return new Response("{}", { status: fail.includes(host) ? 500 : 200 });
  };
  return { sent, fetchImpl };
}

describe("runReminders", () => {
  it("sends 24h and 2h reminders only inside the window", async () => {
    const items = [
      appt("in-24h", new Date(NOW + 24 * 3_600_000 + 5 * 60_000).toISOString()),
      appt("in-2h", new Date(NOW + 2 * 3_600_000 + 10 * 60_000).toISOString(), { email: null }),
      appt("in-5h", new Date(NOW + 5 * 3_600_000).toISOString()),
      appt("cancelled", new Date(NOW + 2 * 3_600_000).toISOString(), { status: "cancelled" }),
    ];
    // 24h + 5 min means the reminder came due 5 min ago; window is 15 min.
    const { sent, fetchImpl } = recorder();
    const report = await runReminders({ env: providers, config, store: staticStore(items), now: NOW + 0, fetchImpl });
    const summary = report.results.map((r) => `${r.uid}:${r.offsetHours}:${r.channel}:${r.status}`);
    expect(summary).toEqual([]);

    const later = await runReminders({ env: providers, config, store: staticStore(items), now: NOW + 10 * 60_000, fetchImpl });
    expect(later.results.map((r) => `${r.uid}:${r.offsetHours}:${r.channel}:${r.status}`)).toEqual([
      "in-24h:24:email:sent",
      "in-24h:24:sms:sent",
      "in-2h:2:sms:sent",
    ]);
    expect(sent.find((s) => s.host === "api.twilio.com")!.body).toContain("Musko+sisanje");
  });

  it("falls back from WhatsApp to SMS", async () => {
    const env = { ...providers, WHATSAPP_ACCESS_TOKEN: "wa", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_TEMPLATE_NAME: "podsetnik" };
    const items = [appt("a", new Date(NOW + 2 * 3_600_000 - 60_000).toISOString(), { email: null })];
    const { sent, fetchImpl } = recorder(["graph.facebook.com"]);
    const report = await runReminders({ env, config, store: staticStore(items), now: NOW, fetchImpl });
    expect(report.results.map((r) => `${r.channel}:${r.status}`)).toEqual(["whatsapp:failed", "sms:sent"]);
    const wa = JSON.parse(sent[0].body);
    expect(wa.template.components[0].parameters.map((p: { text: string }) => p.text)).toEqual([
      "Marko",
      "danas",
      "10:59",
      "Muško šišanje",
      "Sanja",
    ]);
  });

  it("uses Upstash to skip reminders that were already sent", async () => {
    const env = { ...providers, UPSTASH_REDIS_REST_URL: "https://redis.example.com", UPSTASH_REDIS_REST_TOKEN: "t" };
    const claimed = new Set<string>();
    const fetchImpl = async (input: string, init?: RequestInit) => {
      if (input.startsWith("https://redis.example.com")) {
        const [cmd, key] = JSON.parse(String(init?.body));
        if (cmd === "SET") {
          const ok = !claimed.has(key);
          claimed.add(key);
          return new Response(JSON.stringify({ result: ok ? "OK" : null }));
        }
        return new Response(JSON.stringify({ result: 1 }));
      }
      return new Response("{}");
    };
    // Late cron run: due 40 minutes ago is still caught up when a dedup store exists.
    const items = [appt("late", new Date(NOW + 24 * 3_600_000 - 40 * 60_000).toISOString())];
    const first = await runReminders({ env, config, store: staticStore(items), now: NOW, fetchImpl });
    const second = await runReminders({ env, config, store: staticStore(items), now: NOW + 5 * 60_000, fetchImpl });
    expect(first.results.map((r) => r.status)).toEqual(["sent", "sent"]);
    expect(second.results.map((r) => r.status)).toEqual(["duplicate", "duplicate"]);
  });

  it("transliterates SMS text to save message parts", () => {
    expect(toSmsText("Šišanje – Đorđe, ćao, žuto")).toBe("Sisanje - Djordje, cao, zuto");
  });
});

describe("cron endpoint", () => {
  it("requires the cron secret and the feature flag", async () => {
    const req = (auth?: string) =>
      new Request("https://example.com/api/cron/reminders", { headers: auth ? { authorization: auth } : {} });
    expect((await handleRemindersRequest(req(), {})).status).toBe(503);
    expect((await handleRemindersRequest(req("Bearer nope"), { CRON_SECRET: "s3cret" })).status).toBe(401);
    const off = await handleRemindersRequest(req("Bearer s3cret"), { CRON_SECRET: "s3cret" });
    expect(await off.json()).toMatchObject({ disabled: true });
    const mock = await handleRemindersRequest(req("Bearer s3cret"), { CRON_SECRET: "s3cret", REMINDERS_ENABLED: "true" });
    expect(await mock.json()).toMatchObject({ mode: "mock", dryRun: true });
  });
});
