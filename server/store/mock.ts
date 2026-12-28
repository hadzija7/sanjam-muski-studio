import { findService, STAFF_SERVICES } from "../../shared/services.js";
import {
  addDays,
  minutesToTime,
  openingHours,
  SHOP_TIME_ZONE,
  timeToMinutes,
  todayIso,
  utcToZoned,
  zonedToUtc,
} from "../../shared/time.js";
import type { Appointment, StaffBarber } from "../../shared/types.js";
import type { BarberConfig } from "../config.js";
import { StaffError } from "../errors.js";
import type { AppointmentStore, ListRange, NormalizedInput, SlotQuery } from "./types.js";

const SLOT_STEP_MIN = 30;

const FIRST_NAMES = [
  "Marko", "Nikola", "Stefan", "Luka", "Milan", "Aleksandar", "Nemanja", "Lazar",
  "Dušan", "Filip", "Vuk", "Petar", "Miloš", "Đorđe", "Uroš", "Jovan", "Ognjen", "Vladimir",
];
const LAST_NAMES = [
  "Petrović", "Jovanović", "Nikolić", "Marković", "Đorđević", "Stojanović", "Ilić",
  "Pavlović", "Kovačević", "Simić", "Lukić", "Popović", "Savić", "Tomić", "Mitrović",
];

function rng(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function occupiesSlot(a: Appointment): boolean {
  return a.status !== "cancelled";
}

export class MockStore implements AppointmentStore {
  private readonly items = new Map<string, Appointment>();
  private seq = 0;

  constructor(
    private readonly barberList: BarberConfig[],
    private readonly timeZone = SHOP_TIME_ZONE,
    private readonly now: () => number = Date.now,
    seed = true,
  ) {
    if (seed) this.seed();
  }

  private nextUid(): string {
    this.seq += 1;
    return `demo-${this.seq.toString(36)}-${Math.floor(this.now() / 1000).toString(36)}`;
  }

  private seed(): void {
    const today = todayIso(this.timeZone, this.now());
    for (let offset = -7; offset <= 13; offset++) {
      const date = addDays(today, offset);
      const hours = openingHours(date);
      if (!hours) continue;
      this.barberList.forEach((barber, bi) => {
        const rand = rng(`${date}:${barber.id}`);
        let cursor = timeToMinutes(hours.open) + (rand() < 0.5 ? 0 : SLOT_STEP_MIN);
        const close = timeToMinutes(hours.close);
        const busyness = offset <= 0 ? 0.72 - bi * 0.12 : offset < 4 ? 0.55 - bi * 0.1 : 0.4 - bi * 0.1;
        while (cursor < close) {
          const service = STAFF_SERVICES[Math.floor(rand() * STAFF_SERVICES.length)];
          const end = cursor + service.durationMin;
          if (end > close) break;
          if (rand() < busyness) {
            const first = FIRST_NAMES[Math.floor(rand() * FIRST_NAMES.length)];
            const last = LAST_NAMES[Math.floor(rand() * LAST_NAMES.length)];
            const phone = `+3816${Math.floor(rand() * 5)}${String(Math.floor(rand() * 10_000_000)).padStart(7, "0")}`;
            const start = zonedToUtc(date, minutesToTime(cursor), this.timeZone);
            const roll = rand();
            const status = offset < 0 && roll < 0.06 ? "no_show" : offset >= 0 && roll > 0.95 ? "cancelled" : "confirmed";
            const uid = this.nextUid();
            this.items.set(uid, {
              uid,
              barberId: barber.id,
              serviceId: service.id,
              serviceName: service.name,
              start,
              end: new Date(new Date(start).getTime() + service.durationMin * 60_000).toISOString(),
              name: `${first} ${last}`,
              phone,
              email: rand() < 0.4 ? `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[^a-z.]/g, "") + "@example.com" : null,
              note: rand() < 0.15 ? "Skin fade, kraće sa strane" : "",
              status,
              source: rand() < 0.55 ? "online" : "phone",
            });
          }
          cursor += Math.ceil(service.durationMin / SLOT_STEP_MIN) * SLOT_STEP_MIN;
        }
      });
    }
  }

  async barbers(): Promise<StaffBarber[]> {
    return this.barberList.map((b) => ({ id: b.id, name: b.name, serviceIds: STAFF_SERVICES.map((s) => s.id) }));
  }

  async list(range: ListRange): Promise<Appointment[]> {
    return [...this.items.values()]
      .filter((a) => {
        const day = utcToZoned(a.start, this.timeZone).date;
        return day >= range.from && day <= range.to;
      })
      .sort((a, b) => a.start.localeCompare(b.start));
  }

  private requireBarber(barberId: string): BarberConfig {
    const barber = this.barberList.find((b) => b.id === barberId);
    if (!barber) throw new StaffError("invalid", "Nepoznat frizer.");
    return barber;
  }

  private isFree(barberId: string, startMs: number, endMs: number, excludeUid?: string): boolean {
    for (const a of this.items.values()) {
      if (a.uid === excludeUid || a.barberId !== barberId || !occupiesSlot(a)) continue;
      if (overlaps(startMs, endMs, new Date(a.start).getTime(), new Date(a.end).getTime())) return false;
    }
    return true;
  }

  async slots(query: SlotQuery): Promise<string[]> {
    this.requireBarber(query.barberId);
    const service = findService(query.serviceId);
    if (!service) throw new StaffError("invalid", "Nepoznata usluga.");
    const hours = openingHours(query.date);
    if (!hours) return [];
    const out: string[] = [];
    const close = timeToMinutes(hours.close);
    for (let m = timeToMinutes(hours.open); m + service.durationMin <= close; m += SLOT_STEP_MIN) {
      const startMs = new Date(zonedToUtc(query.date, minutesToTime(m), this.timeZone)).getTime();
      if (startMs < this.now()) continue;
      if (this.isFree(query.barberId, startMs, startMs + service.durationMin * 60_000, query.excludeUid)) {
        out.push(minutesToTime(m));
      }
    }
    return out;
  }

  private build(uid: string, input: NormalizedInput, previous?: Appointment): Appointment {
    const service = findService(input.serviceId);
    if (!service) throw new StaffError("invalid", "Nepoznata usluga.");
    this.requireBarber(input.barberId);
    const startMs = new Date(input.startUtc).getTime();
    const endMs = startMs + service.durationMin * 60_000;
    const hours = openingHours(input.date);
    const local = timeToMinutes(input.time);
    if (!hours || local < timeToMinutes(hours.open) || local + service.durationMin > timeToMinutes(hours.close)) {
      throw new StaffError("slot_taken", "Termin je van radnog vremena.");
    }
    if (!this.isFree(input.barberId, startMs, endMs, previous?.uid)) {
      throw new StaffError("slot_taken", "Ovaj termin je u međuvremenu zauzet. Izaberite drugo vreme.");
    }
    return {
      uid,
      barberId: input.barberId,
      serviceId: service.id,
      serviceName: service.name,
      start: new Date(startMs).toISOString(),
      end: new Date(endMs).toISOString(),
      name: input.name,
      phone: input.phone,
      email: input.email || null,
      note: input.note ?? "",
      status: "confirmed",
      source: previous?.source ?? "phone",
    };
  }

  async create(input: NormalizedInput): Promise<Appointment> {
    const appt = this.build(this.nextUid(), input);
    this.items.set(appt.uid, appt);
    return appt;
  }

  private get(uid: string): Appointment {
    const appt = this.items.get(uid);
    if (!appt) throw new StaffError("not_found", "Termin nije pronađen.");
    return appt;
  }

  async update(uid: string, _currentBarberId: string, input: NormalizedInput): Promise<Appointment> {
    const previous = this.get(uid);
    if (previous.status === "cancelled") throw new StaffError("invalid", "Otkazan termin ne može da se menja.");
    if (new Date(previous.start).getTime() <= this.now()) {
      throw new StaffError("invalid", "Termin je već počeo i ne može da se menja.");
    }
    const appt = this.build(uid, input, previous);
    this.items.set(uid, appt);
    return appt;
  }

  async cancel(uid: string): Promise<void> {
    const appt = this.get(uid);
    this.items.set(uid, { ...appt, status: "cancelled" });
  }

  async setNoShow(uid: string, _barberId: string, noShow: boolean): Promise<Appointment> {
    const appt = this.get(uid);
    if (appt.status === "cancelled") throw new StaffError("invalid", "Termin je otkazan.");
    const next: Appointment = { ...appt, status: noShow ? "no_show" : "confirmed" };
    this.items.set(uid, next);
    return next;
  }
}
