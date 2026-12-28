import { STAFF_SERVICES, findService } from "../../shared/services.js";
import { addDays, utcToZoned, zonedToUtc } from "../../shared/time.js";
import type { Appointment, AppointmentStatus, StaffBarber } from "../../shared/types.js";
import type { BarberConfig, ShopConfig } from "../config.js";
import { StaffError } from "../errors.js";
import type { AppointmentStore, ListRange, NormalizedInput, SlotQuery } from "./types.js";

/** Bookings created from the staff app carry this metadata so the agenda can label them. */
export const STAFF_SOURCE_METADATA = { source: "osoblje" } as const;

const BOOKINGS_VERSION = "2024-08-13";
const SLOTS_VERSION = "2024-09-04";
const EVENT_TYPES_VERSION = "2024-06-14";
const EVENT_TYPE_CACHE_MS = 10 * 60_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 10;

/** Cal.com stores phone-only attendees under generated addresses like +3816…@sms.cal.com. */
const PLACEHOLDER_EMAIL = /@(sms\.cal\.com|[\w.-]+\.invalid)$/i;

export interface CalBooking {
  uid: string;
  status: "cancelled" | "accepted" | "rejected" | "pending" | string;
  start: string;
  end: string;
  title?: string;
  eventTypeId?: number;
  eventType?: { id?: number; slug?: string };
  hosts?: { email?: string; username?: string }[];
  attendees?: { name?: string; email?: string; phoneNumber?: string; absent?: boolean }[];
  bookingFieldsResponses?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  rescheduledToUid?: string;
}

interface CalEventType {
  id: number;
  slug: string;
  lengthInMinutes?: number;
}

interface CalEnvelope<T> {
  status?: string;
  data?: T;
  error?: { code?: string; message?: string; details?: unknown };
  message?: string;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const SLOT_TAKEN_PATTERN =
  /no_available_users|not available|unavailable|already (has|have) (a )?booking|booking.*(conflict|limit)|outside.*(availability|bounds|hours)|slot|busy|minimum booking notice/i;

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const STARTED_MESSAGE = "Termin je već počeo i ne može da se menja.";

export class CalStore implements AppointmentStore {
  private readonly eventTypeCache = new Map<string, { at: number; types: Record<string, CalEventType> }>();

  constructor(
    private readonly config: ShopConfig,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
    private readonly now: () => number = Date.now,
  ) {}

  private barber(id: string): BarberConfig {
    const barber = this.config.barbers.find((b) => b.id === id);
    if (!barber) throw new StaffError("invalid", "Nepoznat frizer.");
    return barber;
  }

  private async call<T>(
    apiKey: string,
    path: string,
    version: string | null,
    init: { method?: string; body?: unknown; query?: Record<string, string | number | undefined> } = {},
  ): Promise<T> {
    const url = new URL(`${this.config.calApiUrl}${path}`);
    for (const [k, v] of Object.entries(init.query ?? {})) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
    if (version) headers["cal-api-version"] = version;
    if (init.body !== undefined) headers["Content-Type"] = "application/json";

    let res: Response;
    try {
      res = await this.fetchImpl(url.toString(), {
        method: init.method ?? "GET",
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new StaffError("upstream", "Cal.com trenutno nije dostupan. Pokušajte ponovo za minut.");
    }

    let json: CalEnvelope<T> = {};
    try {
      json = (await res.json()) as CalEnvelope<T>;
    } catch {
      // non-JSON error bodies are handled by status below
    }

    if (!res.ok || json.status === "error") {
      const detail = [json.error?.message, json.message, json.error?.code, JSON.stringify(json.error?.details ?? "")]
        .filter(Boolean)
        .join(" ");
      if (res.status === 401 || res.status === 403) {
        throw new StaffError("upstream", "Cal.com API ključ nije ispravan ili nema pristup ovom terminu.");
      }
      if (res.status === 404) throw new StaffError("not_found", "Termin nije pronađen u Cal.com-u.");
      if ((res.status === 400 || res.status === 409) && /email/i.test(detail) && !SLOT_TAKEN_PATTERN.test(detail)) {
        throw new StaffError(
          "invalid",
          "Cal.com traži email adresu. U Cal.com podešavanjima usluge označite email kao opcioni, a telefon kao obavezan (vidi uputstvo).",
        );
      }
      if ((res.status === 400 || res.status === 409) && SLOT_TAKEN_PATTERN.test(detail)) {
        throw new StaffError("slot_taken", "Ovaj termin je u međuvremenu zauzet. Izaberite drugo vreme.");
      }
      throw new StaffError("upstream", `Cal.com greška (${res.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
    }
    return json.data as T;
  }

  /** service id → Cal.com event type, from explicit config or by matching the service's slug. */
  async eventTypesFor(barber: BarberConfig): Promise<Record<string, CalEventType>> {
    const explicit: Record<string, CalEventType> = {};
    for (const [serviceId, id] of Object.entries(barber.eventTypes)) {
      explicit[serviceId] = { id, slug: findService(serviceId)?.calSlug ?? serviceId };
    }
    if (STAFF_SERVICES.every((s) => explicit[s.id])) return explicit;

    const cached = this.eventTypeCache.get(barber.apiKey);
    let bySlug: Record<string, CalEventType>;
    if (cached && this.now() - cached.at < EVENT_TYPE_CACHE_MS) {
      bySlug = cached.types;
    } else {
      const me = await this.call<{ username?: string }>(barber.apiKey, "/me", null);
      const list = await this.call<CalEventType[]>(barber.apiKey, "/event-types", EVENT_TYPES_VERSION, {
        query: { username: me?.username },
      });
      bySlug = {};
      for (const et of Array.isArray(list) ? list : []) {
        if (et && typeof et.id === "number" && typeof et.slug === "string") bySlug[et.slug] = et;
      }
      this.eventTypeCache.set(barber.apiKey, { at: this.now(), types: bySlug });
    }

    const out: Record<string, CalEventType> = { ...explicit };
    for (const service of STAFF_SERVICES) {
      if (!out[service.id] && bySlug[service.calSlug]) out[service.id] = bySlug[service.calSlug];
    }
    return out;
  }

  private async eventTypeId(barber: BarberConfig, serviceId: string): Promise<number> {
    const types = await this.eventTypesFor(barber);
    const et = types[serviceId];
    if (!et) {
      throw new StaffError(
        "invalid",
        `Usluga „${findService(serviceId)?.name ?? serviceId}” nije povezana sa Cal.com tipom termina za frizera ${barber.name}.`,
      );
    }
    return et.id;
  }

  async barbers(): Promise<StaffBarber[]> {
    return Promise.all(
      this.config.barbers.map(async (b) => {
        const types = await this.eventTypesFor(b);
        return { id: b.id, name: b.name, serviceIds: STAFF_SERVICES.filter((s) => types[s.id]).map((s) => s.id) };
      }),
    );
  }

  toAppointment(booking: CalBooking, barber: BarberConfig, types: Record<string, CalEventType>): Appointment {
    const eventTypeId = booking.eventType?.id ?? booking.eventTypeId;
    const serviceId = Object.entries(types).find(([, et]) => et.id === eventTypeId)?.[0] ?? null;
    const service = serviceId ? findService(serviceId) : undefined;
    const attendee = booking.attendees?.[0] ?? {};
    const responses = booking.bookingFieldsResponses ?? {};
    const email = str(attendee.email);
    let status: AppointmentStatus = "confirmed";
    if (booking.status === "cancelled" || booking.status === "rejected") status = "cancelled";
    else if (attendee.absent) status = "no_show";
    else if (booking.status === "pending") status = "pending";

    return {
      uid: booking.uid,
      barberId: barber.id,
      serviceId,
      serviceName: service?.name || str(booking.title) || str(booking.eventType?.slug),
      start: new Date(booking.start).toISOString(),
      end: new Date(booking.end).toISOString(),
      name: str(attendee.name) || str(responses.name) || "Bez imena",
      phone: str(attendee.phoneNumber) || str(responses.attendeePhoneNumber) || str(responses.phone),
      email: email && !PLACEHOLDER_EMAIL.test(email) ? email : null,
      note: str(responses.notes),
      status,
      source: booking.metadata?.source === STAFF_SOURCE_METADATA.source ? "phone" : "online",
    };
  }

  private attribute(
    booking: CalBooking,
    group: BarberConfig[],
    typesByBarber: Map<string, Record<string, CalEventType>>,
  ): BarberConfig {
    const eventTypeId = booking.eventType?.id ?? booking.eventTypeId;
    const byEventType = group.find((b) => Object.values(typesByBarber.get(b.id) ?? {}).some((et) => et.id === eventTypeId));
    return byEventType ?? group[0];
  }

  async list(range: ListRange): Promise<Appointment[]> {
    const afterStart = zonedToUtc(range.from, "00:00", this.config.timeZone);
    const beforeEnd = zonedToUtc(addDays(range.to, 1), "00:00", this.config.timeZone);

    const typesByBarber = new Map<string, Record<string, CalEventType>>();
    await Promise.all(this.config.barbers.map(async (b) => typesByBarber.set(b.id, await this.eventTypesFor(b))));

    const groups = new Map<string, BarberConfig[]>();
    for (const b of this.config.barbers) groups.set(b.apiKey, [...(groups.get(b.apiKey) ?? []), b]);

    const seen = new Map<string, Appointment>();
    await Promise.all(
      [...groups.entries()].map(async ([apiKey, group]) => {
        for (let page = 0; page < MAX_PAGES; page++) {
          const data = await this.call<CalBooking[]>(apiKey, "/bookings", BOOKINGS_VERSION, {
            query: { afterStart, beforeEnd, take: PAGE_SIZE, skip: page * PAGE_SIZE, sortStart: "asc" },
          });
          const bookings = Array.isArray(data) ? data : [];
          for (const booking of bookings) {
            if (!booking?.uid || !booking.start || booking.rescheduledToUid || seen.has(booking.uid)) continue;
            const barber = this.attribute(booking, group, typesByBarber);
            seen.set(booking.uid, this.toAppointment(booking, barber, typesByBarber.get(barber.id) ?? {}));
          }
          if (bookings.length < PAGE_SIZE) break;
        }
      }),
    );
    return [...seen.values()].sort((a, b) => a.start.localeCompare(b.start));
  }

  async slots(query: SlotQuery): Promise<string[]> {
    const barber = this.barber(query.barberId);
    const eventTypeId = await this.eventTypeId(barber, query.serviceId);
    const data = await this.call<Record<string, (string | { start?: string })[]>>(barber.apiKey, "/slots", SLOTS_VERSION, {
      query: {
        eventTypeId,
        start: query.date,
        end: query.date,
        timeZone: this.config.timeZone,
        bookingUidToReschedule: query.excludeUid,
      },
    });
    const out = new Set<string>();
    for (const list of Object.values(data ?? {})) {
      for (const slot of Array.isArray(list) ? list : []) {
        const start = typeof slot === "string" ? slot : slot?.start;
        if (!start) continue;
        const ms = new Date(start).getTime();
        if (Number.isNaN(ms) || ms < this.now()) continue;
        const local = utcToZoned(ms, this.config.timeZone);
        if (local.date === query.date) out.add(local.time);
      }
    }
    return [...out].sort();
  }

  private async getBooking(barber: BarberConfig, uid: string): Promise<Appointment> {
    const booking = await this.call<CalBooking>(barber.apiKey, `/bookings/${encodeURIComponent(uid)}`, BOOKINGS_VERSION);
    return this.toAppointment(booking, barber, await this.eventTypesFor(barber));
  }

  private async rawBooking(barber: BarberConfig, uid: string): Promise<CalBooking> {
    return this.call<CalBooking>(barber.apiKey, `/bookings/${encodeURIComponent(uid)}`, BOOKINGS_VERSION);
  }

  async create(input: NormalizedInput): Promise<Appointment> {
    const barber = this.barber(input.barberId);
    const eventTypeId = await this.eventTypeId(barber, input.serviceId);
    const responses: Record<string, string> = {};
    if (input.note) responses.notes = input.note;
    const booking = await this.call<CalBooking>(barber.apiKey, "/bookings", BOOKINGS_VERSION, {
      method: "POST",
      body: {
        start: input.startUtc,
        eventTypeId,
        attendee: {
          name: input.name,
          timeZone: this.config.timeZone,
          ...(input.phone ? { phoneNumber: input.phone } : {}),
          language: "sr",
          ...(input.email ? { email: input.email } : {}),
        },
        ...(Object.keys(responses).length ? { bookingFieldsResponses: responses } : {}),
        metadata: STAFF_SOURCE_METADATA,
      },
    });
    return this.toAppointment(booking, barber, await this.eventTypesFor(barber));
  }

  async update(uid: string, currentBarberId: string, input: NormalizedInput): Promise<Appointment> {
    const oldBarber = this.barber(currentBarberId);
    const existing = await this.getBooking(oldBarber, uid);
    if (existing.status === "cancelled") throw new StaffError("invalid", "Otkazan termin ne može da se menja.");
    if (new Date(existing.start).getTime() <= this.now()) throw new StaffError("invalid", STARTED_MESSAGE);
    if (!existing.serviceId) {
      throw new StaffError("invalid", "Usluga ovog termina nije povezana sa aplikacijom; izmenite ga u Cal.com-u.");
    }

    const sameBarber = currentBarberId === input.barberId;
    const sameService = existing.serviceId === input.serviceId;
    const sameDetails =
      existing.name === input.name &&
      existing.phone === input.phone &&
      (existing.email ?? "") === (input.email ?? "") &&
      existing.note === (input.note ?? "");
    const sameStart = new Date(existing.start).getTime() === new Date(input.startUtc).getTime();

    if (sameBarber && sameService && sameDetails) {
      if (sameStart) return existing;
      const moved = await this.call<CalBooking>(oldBarber.apiKey, `/bookings/${encodeURIComponent(uid)}/reschedule`, BOOKINGS_VERSION, {
        method: "POST",
        body: { start: input.startUtc, reschedulingReason: "Izmena termina (osoblje)" },
      });
      return this.toAppointment(moved, oldBarber, await this.eventTypesFor(oldBarber));
    }

    if (!sameBarber) {
      // The new barber's calendar is independent, so book there first and only then free the old slot.
      const created = await this.create(input);
      try {
        await this.cancel(uid, currentBarberId, "Termin premešten kod drugog frizera");
      } catch (err) {
        await this.cancel(created.uid, input.barberId, "Poništena izmena").catch(() => undefined);
        throw err;
      }
      return created;
    }

    // Same barber: Cal.com cannot edit attendee/service in place, so free the slot and re-book.
    await this.cancel(uid, currentBarberId, "Izmena termina (osoblje)");
    try {
      return await this.create(input);
    } catch (err) {
      const local = utcToZoned(existing.start, this.config.timeZone);
      await this.create({
        barberId: currentBarberId,
        serviceId: existing.serviceId,
        date: local.date,
        time: local.time,
        startUtc: existing.start,
        name: existing.name,
        phone: existing.phone,
        email: existing.email ?? undefined,
        note: existing.note,
      }).catch(() => undefined);
      throw err;
    }
  }

  async cancel(uid: string, barberId: string, reason: string): Promise<void> {
    const barber = this.barber(barberId);
    await this.call(barber.apiKey, `/bookings/${encodeURIComponent(uid)}/cancel`, BOOKINGS_VERSION, {
      method: "POST",
      body: { cancellationReason: reason },
    });
  }

  async setNoShow(uid: string, barberId: string, noShow: boolean): Promise<Appointment> {
    const barber = this.barber(barberId);
    const raw = await this.rawBooking(barber, uid);
    const email = raw.attendees?.[0]?.email;
    if (!email) throw new StaffError("invalid", "Termin nema klijenta kog možemo da označimo.");
    const updated = await this.call<CalBooking>(barber.apiKey, `/bookings/${encodeURIComponent(uid)}/mark-absent`, BOOKINGS_VERSION, {
      method: "POST",
      body: { attendees: [{ email, absent: noShow }] },
    });
    const merged: CalBooking = updated?.uid
      ? updated
      : { ...raw, attendees: [{ ...raw.attendees?.[0], absent: noShow }, ...(raw.attendees?.slice(1) ?? [])] };
    return this.toAppointment(merged, barber, await this.eventTypesFor(barber));
  }
}
