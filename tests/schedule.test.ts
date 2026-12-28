import { describe, expect, it } from "vitest";
import type { Appointment } from "../shared/types";
import { freeGaps } from "../src/staff/schedule";

const TZ = "Europe/Belgrade";

function appt(start: string, end: string, status: Appointment["status"] = "confirmed"): Appointment {
  return {
    uid: start,
    barberId: "sanja",
    serviceId: "musko-sisanje",
    serviceName: "Muško šišanje",
    start,
    end,
    name: "Test",
    phone: "",
    email: null,
    note: "",
    status,
    source: "phone",
  };
}

describe("freeGaps", () => {
  const day = "2026-12-29"; // Tuesday, 09:00–19:00
  const before = Date.parse("2026-12-28T12:00:00Z");

  it("finds gaps between bookings and ignores cancelled ones", () => {
    const gaps = freeGaps(
      [
        appt("2026-12-29T08:00:00Z", "2026-12-29T08:30:00Z"), // 09:00–09:30
        appt("2026-12-29T09:00:00Z", "2026-12-29T09:40:00Z"), // 10:00–10:40
        appt("2026-12-29T10:00:00Z", "2026-12-29T17:00:00Z", "cancelled"),
        appt("2026-12-29T12:00:00Z", "2026-12-29T18:00:00Z"), // 13:00–19:00
      ],
      day,
      TZ,
      before,
    );
    expect(gaps).toEqual([
      { start: "09:30", end: "10:00", minutes: 30 },
      { start: "11:00", end: "13:00", minutes: 120 },
    ]);
  });

  it("starts from the next half hour on the current day", () => {
    const now = Date.parse("2026-12-29T13:10:00Z"); // 14:10 local
    expect(freeGaps([], day, TZ, now)).toEqual([{ start: "14:30", end: "19:00", minutes: 270 }]);
  });

  it("returns nothing for past days and Sundays", () => {
    expect(freeGaps([], "2026-12-27", TZ, before)).toEqual([]);
    expect(freeGaps([], "2027-01-03", TZ, before)).toEqual([]);
  });
});
