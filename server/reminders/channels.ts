import { envFlag, type Env } from "../env.js";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type ReminderChannel = "email" | "whatsapp" | "sms";

export interface ReminderMessage {
  name: string;
  dayLabel: string;
  time: string;
  service: string;
  barber: string;
  text: string;
}

async function ensureOk(res: Response, provider: string): Promise<void> {
  if (res.ok) return;
  let detail = "";
  try {
    detail = (await res.text()).slice(0, 300);
  } catch {
    // ignore unreadable bodies
  }
  throw new Error(`${provider} ${res.status}${detail ? `: ${detail}` : ""}`);
}

export function emailConfigured(env: Env): boolean {
  return Boolean(env.RESEND_API_KEY?.trim() && env.REMINDER_EMAIL_FROM?.trim());
}

export function whatsappConfigured(env: Env): boolean {
  return Boolean(env.WHATSAPP_ACCESS_TOKEN?.trim() && env.WHATSAPP_PHONE_NUMBER_ID?.trim() && env.WHATSAPP_TEMPLATE_NAME?.trim());
}

export function smsConfigured(env: Env): boolean {
  return Boolean(
    env.TWILIO_ACCOUNT_SID?.trim() &&
      env.TWILIO_AUTH_TOKEN?.trim() &&
      (env.TWILIO_FROM?.trim() || env.TWILIO_MESSAGING_SERVICE_SID?.trim()),
  );
}

/** Phone channels in the order they should be tried. */
export function phoneChannels(env: Env): ReminderChannel[] {
  const configured = (env.REMINDER_PHONE_CHANNELS?.trim() || "whatsapp,sms")
    .split(",")
    .map((c) => c.trim().toLowerCase())
    .filter((c): c is "whatsapp" | "sms" => c === "whatsapp" || c === "sms");
  return configured.filter((c) => (c === "whatsapp" ? whatsappConfigured(env) : smsConfigured(env)));
}

export async function sendEmail(env: Env, fetchImpl: FetchLike, to: string, subject: string, text: string): Promise<void> {
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.REMINDER_EMAIL_FROM,
      to: [to],
      subject,
      text,
      ...(env.REMINDER_EMAIL_REPLY_TO ? { reply_to: env.REMINDER_EMAIL_REPLY_TO } : {}),
    }),
  });
  await ensureOk(res, "Resend");
}

/**
 * WhatsApp Cloud API only allows business-initiated messages through an approved
 * template. The template body must take 5 variables: name, day, time, service, barber.
 */
export async function sendWhatsApp(env: Env, fetchImpl: FetchLike, toE164: string, msg: ReminderMessage): Promise<void> {
  const version = env.WHATSAPP_API_VERSION?.trim() || "v21.0";
  const res = await fetchImpl(`https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: toE164.replace(/^\+/, ""),
      type: "template",
      template: {
        name: env.WHATSAPP_TEMPLATE_NAME,
        language: { code: env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "sr" },
        components: [
          {
            type: "body",
            parameters: [msg.name, msg.dayLabel, msg.time, msg.service, msg.barber].map((text) => ({ type: "text", text })),
          },
        ],
      },
    }),
  });
  await ensureOk(res, "WhatsApp");
}

const TRANSLIT: Record<string, string> = { č: "c", ć: "c", š: "s", ž: "z", đ: "dj", Č: "C", Ć: "C", Š: "S", Ž: "Z", Đ: "Dj" };

/** Diacritics force UCS-2 SMS encoding (70 chars per part instead of 160). */
export function toSmsText(text: string): string {
  return text.replace(/[čćšžđČĆŠŽĐ]/g, (c) => TRANSLIT[c] ?? c).replace(/[–—]/g, "-");
}

export async function sendSms(env: Env, fetchImpl: FetchLike, toE164: string, text: string): Promise<void> {
  const sid = env.TWILIO_ACCOUNT_SID!.trim();
  const form = new URLSearchParams({ To: toE164, Body: envFlag(env, "REMINDER_SMS_KEEP_DIACRITICS") ? text : toSmsText(text) });
  if (env.TWILIO_MESSAGING_SERVICE_SID?.trim()) form.set("MessagingServiceSid", env.TWILIO_MESSAGING_SERVICE_SID.trim());
  else form.set("From", env.TWILIO_FROM!.trim());
  const auth = Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN!.trim()}`).toString("base64");
  const res = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  await ensureOk(res, "Twilio");
}
