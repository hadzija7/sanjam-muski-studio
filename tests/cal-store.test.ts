import { describe, expect, it } from "vitest";
import { loadShopConfig } from "../server/config";
import { StaffError } from "../server/errors";
import { CalStore, type CalBooking } from "../server/store/cal";

const NOW = Date.parse("2026-12-28T07:00:00Z");

interface Call {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: unknown;
}

type Route = (call: Call) => { status?: number; body: unknown } | undefined;

function fakeCal(routes: Route[]) {
  const calls: Call[] = [];
  const fetchImpl = async (input: string, init?: RequestInit) => {
    const call: Call = {
      method: init?.method ?? "GET",
      url: new URL(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    for (const route of routes) {
      const hit = route(call);
      if (hit) return new Response(JSON.stringify(hit.body), { status: hit.status ?? 200 });
    }
    return new Response(JSON.stringify({ status: "error", error: { message: "unexpected" } }), { status: 500 });
  };
  return { calls, fetchImpl };
}

const eventTypes: Route = (c) => {
  if (c.url.pathname.endsWith("/me")) return { body: { status: "success", data: { username: "sanjam" } } };
  if (c.url.pathname.endsWith("/event-types")) {
    return {
      body: {
        status: "success",
        data: [
          { id: 101, slug: "musko-sisanje", lengthInMinutes: 30 },
          { id: 102, slug: "fade", lengthInMinutes: 40 },
        ],
      },
    };
  }
  return undefined;
};

function booking(overrides: Partial<CalBooking> = {}): CalBooking {
  return {
    uid: "bk_1",
    status: "accepted",
    start: "2026-12-28T09:00:00.000Z",
    end: "2026-12-28T09:30:00.000Z",
    eventType: { id: 101, slug: "musko-sisanje" },
    attendees: [{ name: "Marko Petrović", email: "+38162419722@sms.cal.com", phoneNumber: "+38162419722", absent: false }],
    bookingFieldsResponses: { notes: "kraće" },
    metadata: { source: "osoblje" },
    ...overrides,
  };
}

function store(routes: Route[]) {
  const cal = fakeCal([eventTypes, ...routes]);
  const config = loadShopConfig({ CAL_API_KEY: "cal_test", CAL_BARBER_NAME: "Sanja" });
  return { ...cal, store: new CalStore(config, cal.fetchImpl, () => NOW) };
}

describe("CalStore", () => {
  it("matches services to event types by slug", async () => {
    const { store: s } = store([]);
    const [barber] = await s.barbers();
    expect(barber).toEqual({ id: "sanja", name: "Sanja", serviceIds: ["musko-sisanje", "fade-skin-fade"] });
  });

  it("creates bookings in Cal.com without bypassing availability", async () => {
    const { store: s, calls } = store([
      (c) => (c.method === "POST" && c.url.pathname.endsWith("/bookings") ? { status: 201, body: { status: "success", data: booking() } } : undefined),
    ]);
    const appt = await s.create({
      barberId: "sanja",
      serviceId: "musko-sisanje",
      date: "2026-12-28",
      time: "10:00",
      startUtc: "2026-12-28T09:00:00.000Z",
      name: "Marko Petrović",
      phone: "+38162419722",
      note: "kraće",
    });
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.headers["cal-api-version"]).toBe("2024-08-13");
    expect(post.headers.Authorization).toBe("Bearer cal_test");
    expect(post.body).toEqual({
      start: "2026-12-28T09:00:00.000Z",
      eventTypeId: 101,
      attendee: { name: "Marko Petrović", timeZone: "Europe/Belgrade", phoneNumber: "+38162419722", language: "sr" },
      bookingFieldsResponses: { notes: "kraće" },
      metadata: { source: "osoblje" },
    });
    expect(post.body).not.toHaveProperty("allowConflicts");
    expect(appt).toMatchObject({ uid: "bk_1", serviceId: "musko-sisanje", email: null, source: "phone", note: "kraće" });
  });

  it("maps Cal.com conflicts to slot_taken", async () => {
    const { store: s } = store([
      (c) =>
        c.method === "POST"
          ? { status: 400, body: { status: "error", error: { code: "BadRequestException", message: "no_available_users_found_error" } } }
          : undefined,
    ]);
    const err = await s
      .create({ barberId: "sanja", serviceId: "musko-sisanje", date: "2026-12-28", time: "10:00", startUtc: "2026-12-28T09:00:00Z", name: "A B", phone: "+38162419722" })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StaffError);
    expect((err as StaffError).code).toBe("slot_taken");
  });

  it("lists bookings for the day range and maps statuses", async () => {
    const { store: s, calls } = store([
      (c) =>
        c.method === "GET" && c.url.pathname.endsWith("/bookings")
          ? {
              body: {
                status: "success",
                data: [
                  booking(),
                  booking({ uid: "bk_2", status: "cancelled", metadata: {} }),
                  booking({ uid: "bk_3", attendees: [{ name: "Online Gost", email: "gost@example.com", absent: true }], eventType: { id: 102 } }),
                  booking({ uid: "bk_old", status: "cancelled", rescheduledToUid: "bk_1" }),
                ],
              },
            }
          : undefined,
    ]);
    const list = await s.list({ from: "2026-12-28", to: "2026-12-28" });
    const q = calls.find((c) => c.url.pathname.endsWith("/bookings"))!.url.searchParams;
    expect(q.get("afterStart")).toBe("2026-12-27T23:00:00.000Z");
    expect(q.get("beforeEnd")).toBe("2026-12-28T23:00:00.000Z");
    expect(list.map((a) => [a.uid, a.status, a.source, a.serviceId])).toEqual([
      ["bk_1", "confirmed", "phone", "musko-sisanje"],
      ["bk_2", "cancelled", "online", "musko-sisanje"],
      ["bk_3", "no_show", "phone", "fade-skin-fade"],
    ]);
    expect(list[2].email).toBe("gost@example.com");
  });

  it("returns free slots in shop time", async () => {
    const { store: s, calls } = store([
      (c) =>
        c.url.pathname.endsWith("/slots")
          ? {
              body: {
                status: "success",
                data: { "2026-12-28": [{ start: "2026-12-28T07:30:00.000+01:00" }, { start: "2026-12-28T10:00:00.000+01:00" }] },
              },
            }
          : undefined,
    ]);
    const slots = await s.slots({ barberId: "sanja", serviceId: "fade-skin-fade", date: "2026-12-28", excludeUid: "bk_1" });
    expect(slots).toEqual(["10:00"]);
    const q = calls.find((c) => c.url.pathname.endsWith("/slots"))!;
    expect(q.headers["cal-api-version"]).toBe("2024-09-04");
    expect(q.url.searchParams.get("eventTypeId")).toBe("102");
    expect(q.url.searchParams.get("bookingUidToReschedule")).toBe("bk_1");
  });

  it("reschedules when only the time changes", async () => {
    const { store: s, calls } = store([
      (c) => (c.method === "GET" && c.url.pathname.endsWith("/bookings/bk_1") ? { body: { status: "success", data: booking() } } : undefined),
      (c) =>
        c.url.pathname.endsWith("/reschedule")
          ? { status: 201, body: { status: "success", data: booking({ uid: "bk_new", start: "2026-12-28T12:00:00Z", end: "2026-12-28T12:30:00Z" }) } }
          : undefined,
    ]);
    const appt = await s.update("bk_1", "sanja", {
      barberId: "sanja",
      serviceId: "musko-sisanje",
      date: "2026-12-28",
      time: "13:00",
      startUtc: "2026-12-28T12:00:00.000Z",
      name: "Marko Petrović",
      phone: "+38162419722",
      note: "kraće",
    });
    expect(appt.uid).toBe("bk_new");
    expect(calls.some((c) => c.url.pathname.endsWith("/cancel"))).toBe(false);
  });

  it("re-books (cancel + create) when the service changes, restoring the original on failure", async () => {
    const posts: string[] = [];
    let creates = 0;
    const { store: s } = store([
      (c) => (c.method === "GET" && c.url.pathname.endsWith("/bookings/bk_1") ? { body: { status: "success", data: booking() } } : undefined),
      (c) => {
        if (c.method !== "POST") return undefined;
        posts.push(c.url.pathname.split("/v2")[1]);
        if (c.url.pathname.endsWith("/cancel")) return { body: { status: "success", data: {} } };
        creates += 1;
        if (creates === 1) return { status: 400, body: { status: "error", error: { message: "User either already has booking at this time or is not available" } } };
        return { status: 201, body: { status: "success", data: booking({ uid: "bk_restored" }) } };
      },
    ]);
    const err = await s
      .update("bk_1", "sanja", {
        barberId: "sanja",
        serviceId: "fade-skin-fade",
        date: "2026-12-28",
        time: "10:00",
        startUtc: "2026-12-28T09:00:00.000Z",
        name: "Marko Petrović",
        phone: "+38162419722",
      })
      .catch((e: unknown) => e);
    expect((err as StaffError).code).toBe("slot_taken");
    expect(posts).toEqual(["/bookings/bk_1/cancel", "/bookings", "/bookings"]);
  });

  it("refuses to edit appointments that started or have an unmapped event type", async () => {
    const input = {
      barberId: "sanja",
      serviceId: "musko-sisanje",
      date: "2026-12-28",
      time: "13:00",
      startUtc: "2026-12-28T12:00:00.000Z",
      name: "Marko Petrović",
      phone: "+38162419722",
    };
    for (const data of [booking({ start: "2026-12-28T06:30:00.000Z" }), booking({ eventType: { id: 999, slug: "nepoznato" } })]) {
      const { store: s, calls } = store([
        (c) => (c.method === "GET" && c.url.pathname.endsWith("/bookings/bk_1") ? { body: { status: "success", data } } : undefined),
      ]);
      const err = await s.update("bk_1", "sanja", input).catch((e: unknown) => e);
      expect((err as StaffError).code).toBe("invalid");
      expect(calls.some((c) => c.method === "POST")).toBe(false);
    }
  });

  it("marks no-show with the attendee's Cal.com email", async () => {
    const { store: s, calls } = store([
      (c) => (c.method === "GET" && c.url.pathname.endsWith("/bookings/bk_1") ? { body: { status: "success", data: booking() } } : undefined),
      (c) =>
        c.url.pathname.endsWith("/mark-absent")
          ? { body: { status: "success", data: booking({ attendees: [{ name: "Marko Petrović", email: "+38162419722@sms.cal.com", absent: true }] }) } }
          : undefined,
    ]);
    const appt = await s.setNoShow("bk_1", "sanja", true);
    expect(appt.status).toBe("no_show");
    expect(calls.find((c) => c.url.pathname.endsWith("/mark-absent"))!.body).toEqual({
      attendees: [{ email: "+38162419722@sms.cal.com", absent: true }],
    });
  });
});
