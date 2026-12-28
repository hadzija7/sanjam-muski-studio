export type AppointmentStatus = "confirmed" | "pending" | "cancelled" | "no_show";

export type AppointmentSource = "phone" | "online";

export interface Appointment {
  uid: string;
  barberId: string;
  serviceId: string | null;
  serviceName: string;
  /** UTC ISO timestamps */
  start: string;
  end: string;
  name: string;
  phone: string;
  email: string | null;
  note: string;
  status: AppointmentStatus;
  source: AppointmentSource;
}

export interface StaffBarber {
  id: string;
  name: string;
  serviceIds: string[];
}

export interface StaffService {
  id: string;
  name: string;
  durationMin: number;
}

export type StaffMode = "cal" | "mock";

export interface StaffConfig {
  mode: StaffMode;
  timeZone: string;
  barbers: StaffBarber[];
  services: StaffService[];
}

export interface SessionResponse {
  authenticated: boolean;
  config?: StaffConfig;
  /** Shown on the login screen when the shop runs in demo mode. */
  demoPassword?: string;
  loginDisabled?: boolean;
}

export interface AppointmentInput {
  barberId: string;
  serviceId: string;
  /** YYYY-MM-DD in the shop time zone */
  date: string;
  /** HH:MM in the shop time zone */
  time: string;
  name: string;
  phone: string;
  email?: string;
  note?: string;
}

export type ApiErrorCode =
  | "unauthorized"
  | "invalid"
  | "slot_taken"
  | "not_found"
  | "upstream"
  | "rate_limited"
  | "login_disabled";

export interface ApiErrorBody {
  error: ApiErrorCode;
  message: string;
}
