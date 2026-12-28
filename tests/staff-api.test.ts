import { describe, expect, it } from "vitest";
import type { Appointment } from "../shared/types";
import { loadShopConfig, MOCK_BARBERS } from "../server/config";
import { createSessionToken, verifySessionToken } from "../server/auth";
import { handleStaffRequest } from "../server/staff-api";
import { MockStore } from "../server/store/mock";

// Monday 28 Dec 2026, 08:00 in Belgrade
const NOW = Date.parse("2026-12-28T07:00:00Z");

function setup(env: Record<string, string | undefined> = { STAFF_PASSWORD: "makaze" }) {
  const config = loadShopConfig({});
  const store = new MockStore(MOCK_BARBERS, config.timeZone, () => NOW, false);
  const deps = { env, now: () => NOW, resolve: () => ({ config, store }) };
  let cookie = "";
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await handleStaffRequest(
      new Request(`https://example.com/api/staff/${path}`, {
        method,
        headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      deps,
    );
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { call, store };
}

const booking = {
  barberId: "sanja",
  serviceId: "musko-sisanje",
  date: "2026-12-28",
  time: "10:00",
  name: "Marko Petrović",
  phone: "062 419 722",
};

describe("staff API auth", () => {
  it("rejects requests without a session", async () => {
    const { call } = setup();
    expect((await call("GET", "appointments?from=2026-12-28")).status).toBe(401);
    const session = await call("GET", "session");
    expect(session.body).toEqual({ authenticated: false });
  });

  it("rejects a wrong password and accepts the right one", async () => {
    const { call } = setup();
    expect((await call("POST", "login", { password: "pogresno" })).status).toBe(401);
    expect((await call("POST", "login", { password: "makaze" })).status).toBe(200);
    const session = await call("GET", "session");
    expect(session.body.authenticated).toBe(true);
    expect((session.body.config as { mode: string }).mode).toBe("mock");
  });

  it("offers a demo password outside production only", async () => {
    expect((await setup({}).call("GET", "session")).body.demoPassword).toBe("demo");
    const prod = await setup({ VERCEL_ENV: "production" }).call("POST", "login", { password: "demo" });
    expect(prod.status).toBe(503);
  });

  it("never offers the demo password when Cal.com is configured", async () => {
    for (const env of [{ CAL_API_KEY: "cal_live_x" }, { CAL_BARBERS: '[{"name":"Sanja"}]' }]) {
      const { call } = setup(env);
      expect((await call("GET", "session")).body).toEqual({ authenticated: false, loginDisabled: true });
      expect((await call("POST", "login", { password: "demo" })).status).toBe(503);
    }
  });

  it("expires and invalidates session tokens", () => {
    const env = { STAFF_PASSWORD: "makaze" };
    const token = createSessionToken(env, "makaze", NOW);
    expect(verifySessionToken(env, token, NOW)).toBe(true);
    expect(verifySessionToken(env, token, NOW + 31 * 86_400_000)).toBe(false);
    expect(verifySessionToken({ STAFF_PASSWORD: "nova-lozinka" }, token, NOW)).toBe(false);
    expect(verifySessionToken(env, `${token}x`, NOW)).toBe(false);
  });
});

describe("staff API bookings (mock store)", () => {
  it("creates a phone booking and prevents double-booking the same barber", async () => {
    const { call } = setup();
    await call("POST", "login", { password: "makaze" });

    const created = await call("POST", "appointments", booking);
    expect(created.status).toBe(201);
    const appt = created.body.appointment as Appointment;
    expect(appt).toMatchObject({ phone: "+38162419722", status: "confirmed", source: "phone" });
    expect(appt.start).toBe("2026-12-28T09:00:00.000Z");

    const clash = await call("POST", "appointments", { ...booking, time: "10:00", name: "Drugi Klijent" });
    expect(clash.status).toBe(409);
    expect(clash.body.error).toBe("slot_taken");

    const otherBarber = await call("POST", "appointments", { ...booking, barberId: "marko", name: "Drugi Klijent" });
    expect(otherBarber.status).toBe(201);

    const slots = await call("GET", "slots?barberId=sanja&serviceId=musko-sisanje&date=2026-12-28");
    expect(slots.body.slots).not.toContain("10:00");
    expect(slots.body.slots).toContain("10:30");
  });

  it("edits, marks no-show and cancels", async () => {
    const { call } = setup();
    await call("POST", "login", { password: "makaze" });
    const appt = (await call("POST", "appointments", booking)).body.appointment as Appointment;

    const edited = await call("PATCH", `appointments/${appt.uid}`, {
      ...booking,
      time: "11:30",
      serviceId: "fade-skin-fade",
      currentBarberId: "sanja",
    });
    expect(edited.status).toBe(200);
    expect(edited.body.appointment).toMatchObject({ start: "2026-12-28T10:30:00.000Z", serviceName: "Fade & Skin Fade" });

    const noShow = await call("POST", `appointments/${appt.uid}/no-show`, { barberId: "sanja", noShow: true });
    expect((noShow.body.appointment as Appointment).status).toBe("no_show");

    expect((await call("POST", `appointments/${appt.uid}/cancel`, { barberId: "sanja" })).status).toBe(200);
    const list = await call("GET", "appointments?from=2026-12-28&to=2026-12-28");
    expect((list.body.appointments as Appointment[])[0].status).toBe("cancelled");

    const slots = await call("GET", "slots?barberId=sanja&serviceId=musko-sisanje&date=2026-12-28");
    expect(slots.body.slots).toContain("11:30");
  });

  it("validates input in Serbian", async () => {
    const { call } = setup();
    await call("POST", "login", { password: "makaze" });
    const badPhone = await call("POST", "appointments", { ...booking, phone: "12" });
    expect(badPhone.status).toBe(400);
    expect(badPhone.body.message).toMatch(/telefona/);
    const past = await call("POST", "appointments", { ...booking, time: "07:00" });
    expect(past.status).toBe(400);
    const sunday = await call("POST", "appointments", { ...booking, date: "2027-01-03" });
    expect(sunday.body.error).toBe("slot_taken");
  });
});

describe("loadShopConfig", () => {
  it("uses mock mode without a Cal.com key", () => {
    expect(loadShopConfig({}).mode).toBe("mock");
  });

  it("reads a single barber from CAL_API_KEY", () => {
    const config = loadShopConfig({ CAL_API_KEY: "cal_live_x", CAL_BARBER_NAME: "Sanja" });
    expect(config).toMatchObject({ mode: "cal", barbers: [{ id: "sanja", name: "Sanja", apiKey: "cal_live_x" }] });
  });

  it("reads several barbers with their own keys", () => {
    const config = loadShopConfig({
      CAL_API_KEY: "key-a",
      CAL_API_KEY_MARKO: "key-b",
      CAL_BARBERS: JSON.stringify([
        { name: "Sanja", eventTypes: { "musko-sisanje": 11 } },
        { name: "Marko Đurić", apiKeyEnv: "CAL_API_KEY_MARKO" },
      ]),
    });
    expect(config.barbers.map((b) => [b.id, b.apiKey])).toEqual([
      ["sanja", "key-a"],
      ["marko-djuric", "key-b"],
    ]);
    expect(config.barbers[0].eventTypes).toEqual({ "musko-sisanje": 11 });
  });

  it("fails loudly when a barber's key is missing", () => {
    expect(() =>
      loadShopConfig({ CAL_API_KEY: "a", CAL_BARBERS: '[{"name":"A"},{"name":"B","apiKeyEnv":"NOPE"}]' }),
    ).toThrow(/Missing Cal.com API key for: B/);
  });
});
