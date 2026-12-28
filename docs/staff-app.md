# Staff appointments app (`/osoblje`)

A tablet-first app for barbers to see and manage every appointment, both online and phone bookings, in one place. The UI is in Serbian (Latin script). It lives in this repository and deploys with the website, at `https://<your-domain>/osoblje/`.

## How it works

```
 Website (Cal.com embed) ──┐
                           ├──►  Cal.com  ◄── /api/staff (Vercel functions) ◄── /osoblje (tablet)
 Phone call → barber ──────┘        │
                                    └── Workflows: email / SMS / WhatsApp reminders
```

- **Cal.com is the only source of truth.** Phone bookings made in `/osoblje` are created in Cal.com through API v2 (`POST /v2/bookings`). The agenda reads `GET /v2/bookings`, and free times come from `GET /v2/slots`. Cal.com checks availability on every booking, so a phone booking and an online booking can't take the same slot. If two people try at once, the second one gets "Ovaj termin je u međuvremenu zauzet" and the time grid refreshes. The app never sends `allowConflicts`.
- **There's no database.** The app stores nothing itself, so there's nothing to back up or keep in sync.
- **The Cal.com API key stays on the server.** The browser only talks to `/api/staff/*`, and every request needs the staff session cookie.
- **Editing a booking:** if only the time changes, the app uses Cal.com's *reschedule*. If the barber, service, name or phone changes, the app re-books: it creates the new booking and cancels the old one. If the new booking fails, it restores the old one. Cal.com doesn't support editing attendee or service in place.
- **No-show** uses Cal.com's *mark absent*, so it also shows up in Cal.com and can trigger the "no-show updated" workflow.
- **Without a Cal.com key** (local development, previews) the app runs in **demo mode** with sample appointments, and outside production the password is `demo`. As soon as a Cal.com key is configured, the demo password stops working and `STAFF_PASSWORD` is required, including on preview deployments.

## One-time setup (owner)

### 1. Cal.com account and event types

1. Create a free Cal.com account (for example username `sanjammuskistudio`) and connect the shop's Google Calendar (Gmail account) under *Settings → Calendars*. Bookings then also appear in Google Calendar, and anything already in that calendar blocks the slot.
2. Under *Availability*, set the working hours: Mon–Fri 09:00–19:00, Sat 09:00–14:00, time zone *Europe/Belgrade*.
3. Create one **event type per service**. Use these slugs so the website and the staff app match them automatically:

   | Service | Slug | Length |
   | --- | --- | --- |
   | Muško šišanje | `musko-sisanje` | 30 min |
   | Fade & Skin Fade | `fade` | 40 min |
   | Šišanje + Brada | `sisanje-i-brada` | 50 min |
   | Uređivanje brade | `brada` | 20 min |
   | Dečije šišanje | `decije-sisanje` | 25 min |
   | Šišanje mašinicom & Pranje | `masinica` | 20 min |

4. In **each event type → Advanced → Booking questions**:
   - Make **Phone number** (`attendeePhoneNumber`) **required**, so online customers leave a number for reminders.
   - Make **Email** **optional**. Phone customers usually don't give an email, and Cal.com refuses such bookings if email is required. The app shows a clear error if this step is missing.
   - Optionally set *Location → In person* to `Kosančić Ivana 24, Novi Sad`.
5. Create an API key under *Settings → Developer → API Keys* (no expiry). It starts with `cal_live_`.
6. Optional check: `CAL_API_KEY=cal_live_… npm run cal:event-types -- "Sanja"` lists the event types and confirms all six slugs were found.

### 2. Vercel environment variables

Set these in Vercel → Project → Settings → Environment Variables (Production), then redeploy:

| Variable | Required | Value |
| --- | --- | --- |
| `STAFF_PASSWORD` | yes | Shop password for the tablets (choose something longer than 8 characters) |
| `CAL_API_KEY` | yes | The `cal_live_…` key |
| `CAL_BARBER_NAME` | no | Name shown in the app (default `Sanja`) |
| `VITE_CAL_BARBERS` | with 2+ barbers | Website barber picker: JSON list of name + Cal.com username (see *Several barbers*). Build-time, so redeploy after changing it. |
| `VITE_CAL_USERNAME` | yes | Single-barber fallback: the Cal.com username the website uses when `VITE_CAL_BARBERS` is unset or invalid. |
| `STAFF_SESSION_SECRET` | no | Random 32+ characters. Change it to sign out all devices. |

> **Important:** until `VITE_CAL_BARBERS` or `VITE_CAL_USERNAME` is set, the website's built-in booking form only saves bookings in the *customer's own browser*. The shop never sees them. Set it at the same time as `CAL_API_KEY`.

### 3. Several barbers

Each barber needs their own calendar so two barbers can work at the same time:

- **Free option:** each barber makes their own free Cal.com account with the six event types (same slugs) and an API key. Configure:

  ```
  CAL_BARBERS=[{"name":"Sanja","apiKeyEnv":"CAL_API_KEY"},{"name":"Anita","apiKeyEnv":"CAL_API_KEY_ALEKSANDAR"}]
  CAL_API_KEY=cal_live_…             # Sanja's key
  CAL_API_KEY_ALEKSANDAR=cal_live_…  # Anita's key (the variable name is only a label)
  ```

- **Cal.com Teams plan** (paid per user, one shared team): each barber's event types live under the team. Give each barber explicit event type IDs: `{"name":"Anita","eventTypes":{"musko-sisanje":123456,…}}`.

#### Barber choice on the website

The public booking section asks the customer to pick a barber first, then the service. It then opens that barber's Cal.com page for the service (`cal.com/<username>/<slug>`). Configure the list with one build-time variable:

```
VITE_CAL_BARBERS=[{"name":"Sanja","calUsername":"aleksandar-hadzibabic-avpfp1"},{"name":"Anita","calUsername":"aleksandar-hadzibabic-yccomr"}]
```

- `name` is what customers see in the picker, in the listed order. `calUsername` is the part after `cal.com/` in the barber's booking link.
- **Renaming a barber** only takes an env change: edit `name` here (and in `CAL_BARBERS` for the staff app), then redeploy. No code change is needed.
- With one entry, or with `VITE_CAL_BARBERS` unset, the picker is hidden and the site books with `VITE_CAL_USERNAME` as before. Invalid JSON or entries are ignored, with a warning in the browser console.
- **"Bilo koji slobodan" (any available barber):** the site reads each barber's *public* availability from Cal.com (`GET api.cal.com/v2/slots` by username and slug, which needs no API key) and shows all free times combined. When the customer picks a time, the site assigns a barber who is free then: the one with more free time that day, alternating when they're equally busy. It then opens that barber's Cal.com page with the time already selected. No keys reach the browser. Cal.com still makes the final availability check, so two customers can't take the same slot.
- **Profile names:** the Cal.com booking page shows the barber's *Cal.com profile name*, not the name from `VITE_CAL_BARBERS`. Both accounts currently show "Aleksandar Hadzibabic". In each Cal.com account, open *Settings → My account → Profile* and set **Full name** (e.g. "Sanja", "Anita"), optionally adding a photo. Customers see it on the booking page and in confirmation emails.

### 4. Tablets

Open `https://<your-domain>/osoblje/` on each tablet and phone, sign in once (it stays signed in for 30 days), then use *Share → Add to Home Screen* (iPad) or *Install app* (Android/Chrome). It opens full-screen like an app.

## Reminders (24 h and 2 h before)

### Recommended: Cal.com Workflows (no code, works on the Free plan)

In Cal.com → *Workflows* → *New*:

1. Trigger **Before event starts**, **24 hours**, applied to all six event types.
   - Step *Send email to attendee*. On the Free plan the email uses Cal.com's standard reminder text, which has reschedule and cancel links.
   - Step *Send SMS to attendee* (text is editable), for example: `Podsetnik: {ATTENDEE_NAME}, {EVENT_DATE} u {EVENT_TIME} imate termin u Sanja M Muski Studio, Kosancic Ivana 24. Otkazivanje: +381 62 419 722` (Cal.com's variable picker lists the exact names). Or *Send WhatsApp to attendee* (Cal.com's fixed default message, which can't be customized).
2. A second workflow with **2 hours**, SMS or WhatsApp only.

Workflows also run for bookings created from the staff app, because they are normal Cal.com bookings.

**Cost and plan:** Workflows (email, SMS, WhatsApp) are on every Cal.com plan, including Free. SMS and WhatsApp use **Cal.com credits** (1 credit = $0.01, Twilio price + 80%). The Free plan includes no credits, so buy them under *Settings → Billing*. The Teams plan includes 750 credits per member each month. If credits run out, Cal.com falls back to email only. Make sure customers' phone numbers are collected (the *Phone number required* step above).

### Alternative: built-in reminders (own providers, custom Serbian WhatsApp text)

Use this only if Cal.com Workflows don't fit, for example if you want your own WhatsApp Business number and Serbian template or a cheaper SMS provider. **Don't enable both, or customers get two reminders.**

`GET /api/cron/reminders` (header `Authorization: Bearer $CRON_SECRET`) reads upcoming bookings from Cal.com and sends:

- **email** through [Resend](https://resend.com) when the client has a real email (`RESEND_API_KEY`, `REMINDER_EMAIL_FROM` on a domain verified in Resend), and
- **WhatsApp** through the [WhatsApp Cloud API](https://developers.facebook.com/docs/whatsapp/cloud-api) (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`), falling back to **SMS** through [Twilio](https://www.twilio.com) (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`). Set the order with `REMINDER_PHONE_CHANNELS`. SMS text is sent without diacritics (č→c…) so each message fits in one SMS part.

Setup:

1. `REMINDERS_ENABLED=true`, `CRON_SECRET=<random>`, `REMINDER_OFFSETS_HOURS=24,2`, plus the provider variables (see `.env.example`).
2. WhatsApp: in Meta Business Manager create a *Utility* template in Serbian (`sr`) with 5 body variables, for example:
   `Poštovani {{1}}, podsećamo vas na termin {{2}} u {{3}} ({{4}}, frizer {{5}}). Sanja M Muški Studio, Kosančić Ivana 24. Za otkazivanje pozovite +381 62 419 722.`
3. Call the endpoint every 15 minutes:
   - **[cron-job.org](https://cron-job.org)** (free): URL `https://<domain>/api/cron/reminders`, every 15 min, header `Authorization: Bearer <CRON_SECRET>`.
   - or, on **Vercel Pro**, add to `vercel.json`: `"crons": [{ "path": "/api/cron/reminders", "schedule": "*/15 * * * *" }]`. Vercel sends `CRON_SECRET` automatically. The Hobby plan only allows daily crons, which is too infrequent.
4. Recommended: add a free [Upstash Redis](https://upstash.com) database (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`). Each reminder is then recorded once, so a late or repeated scheduler run never double-sends or skips. Without it, a reminder is sent only if the run happens within `REMINDER_WINDOW_MINUTES` of its due time.
5. Test without sending: `curl -H "Authorization: Bearer $CRON_SECRET" "https://<domain>/api/cron/reminders?dryRun=1"`.

iMessage isn't offered: Apple has no business API for it.

## Development

```bash
npm install
npm run dev          # site at http://localhost:5173, staff app at /osoblje/ (demo mode, password "demo")
npm test             # unit and API tests (mock store, Cal.com client against a fake API, reminders)
npm run build        # type-check + production build
```

Put real keys in `.env.local` (see `.env.example`) to run the dev server against Cal.com. The Vite dev server serves the same `/api` handlers as Vercel.

| Path | What |
| --- | --- |
| `osoblje/index.html`, `src/staff/` | Staff UI (React) |
| `api/staff.ts`, `api/cron/reminders.ts` | Vercel function entry points |
| `server/staff-api.ts` | Routing, auth, validation |
| `server/store/cal.ts` | Cal.com API v2 client |
| `server/store/mock.ts` | Demo data store |
| `server/reminders/` | Optional built-in reminders |
| `shared/` | Types, time zone and phone helpers used by both sides |

### Known limits

- In demo mode, sample data lives in the memory of one server instance. It resets on redeploy or cold start and is only meant for trying the app.
- When a re-booking edit changes the service or the client's details, Cal.com sends the client a cancellation email and a new confirmation email (if they gave an email). Time-only changes are a single reschedule.
- Appointments that have already started can't be edited, because Cal.com refuses bookings in the past. They can still be marked no-show or cancelled. Bookings whose Cal.com event type doesn't match one of the six slugs are shown but can only be edited in Cal.com.
- Staff can only book times Cal.com offers as free (working hours, minimum notice, buffers). To squeeze in an extra client, adjust availability in Cal.com.
