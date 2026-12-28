import type {
  ApiErrorBody,
  ApiErrorCode,
  Appointment,
  AppointmentInput,
  SessionResponse,
} from "../../shared/types";

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/staff/${path}`, {
      method: init.method ?? "GET",
      credentials: "same-origin",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError("upstream", "Nema internet veze. Proverite Wi‑Fi pa pokušajte ponovo.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & Partial<ApiErrorBody>;
  if (!res.ok) {
    throw new ApiError(data.error ?? "upstream", data.message ?? "Došlo je do greške.", res.status);
  }
  return data;
}

export const staffApi = {
  session: () => request<SessionResponse>("session"),
  login: (password: string) => request<{ ok: true }>("login", { method: "POST", body: { password } }),
  logout: () => request<{ ok: true }>("logout", { method: "POST", body: {} }),
  list: (from: string, to: string) =>
    request<{ appointments: Appointment[] }>(`appointments?from=${from}&to=${to}`).then((r) => r.appointments),
  slots: (q: { barberId: string; serviceId: string; date: string; excludeUid?: string }) => {
    const params = new URLSearchParams({ barberId: q.barberId, serviceId: q.serviceId, date: q.date });
    if (q.excludeUid) params.set("excludeUid", q.excludeUid);
    return request<{ slots: string[] }>(`slots?${params}`).then((r) => r.slots);
  },
  create: (input: AppointmentInput) =>
    request<{ appointment: Appointment }>("appointments", { method: "POST", body: input }).then((r) => r.appointment),
  update: (uid: string, currentBarberId: string, currentStart: string, input: AppointmentInput) =>
    request<{ appointment: Appointment }>(`appointments/${encodeURIComponent(uid)}`, {
      method: "PATCH",
      body: { ...input, currentBarberId, currentStart },
    }).then((r) => r.appointment),
  cancel: (uid: string, barberId: string) =>
    request<{ ok: true }>(`appointments/${encodeURIComponent(uid)}/cancel`, { method: "POST", body: { barberId } }),
  setNoShow: (uid: string, barberId: string, noShow: boolean) =>
    request<{ appointment: Appointment }>(`appointments/${encodeURIComponent(uid)}/no-show`, {
      method: "POST",
      body: { barberId, noShow },
    }).then((r) => r.appointment),
};
