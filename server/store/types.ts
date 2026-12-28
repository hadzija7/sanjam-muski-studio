import type { Appointment, AppointmentInput, StaffBarber } from "../../shared/types.js";

export interface ListRange {
  /** Inclusive YYYY-MM-DD in shop time */
  from: string;
  /** Inclusive YYYY-MM-DD in shop time */
  to: string;
}

export interface SlotQuery {
  barberId: string;
  serviceId: string;
  date: string;
  /** Booking being edited: its own time must count as free. */
  excludeUid?: string;
}

/** Normalized booking input (phone already E.164, start computed). */
export interface NormalizedInput extends Omit<AppointmentInput, "phone"> {
  phone: string;
  startUtc: string;
}

export interface AppointmentStore {
  barbers(): Promise<StaffBarber[]>;
  list(range: ListRange): Promise<Appointment[]>;
  /** Free start times ("HH:MM", shop time) for the given day. */
  slots(query: SlotQuery): Promise<string[]>;
  create(input: NormalizedInput): Promise<Appointment>;
  update(uid: string, currentBarberId: string, input: NormalizedInput): Promise<Appointment>;
  cancel(uid: string, barberId: string, reason: string): Promise<void>;
  setNoShow(uid: string, barberId: string, noShow: boolean): Promise<Appointment>;
}
