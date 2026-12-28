import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone } from "../shared/phone";
import { addDays, formatDayLong, isIsoDate, startOfWeek, todayIso, utcToZoned, zonedToUtc } from "../shared/time";

describe("normalizePhone", () => {
  it.each([
    ["062 419 722", "+38162419722"],
    ["062/419-722", "+38162419722"],
    ["+381 62 419 722", "+38162419722"],
    ["00381624197220", "+381624197220"],
    ["381641234567", "+381641234567"],
    ["+381 0641234567", "+381641234567"],
    ["641234567", "+381641234567"],
    ["+49 151 2345 6789", "+4915123456789"],
  ])("%s → %s", (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });

  it.each(["", "abc", "12", "+381+62"])("rejects %j", (raw) => {
    expect(normalizePhone(raw)).toBeNull();
  });

  it("formats Serbian numbers nationally", () => {
    expect(formatPhone("+38162419722")).toBe("062 419 722");
    expect(formatPhone("+381641234567")).toBe("064 123 4567");
    expect(formatPhone("+4915123456789")).toBe("+4915123456789");
  });
});

describe("time helpers (Europe/Belgrade)", () => {
  it("converts wall-clock time to UTC in winter and summer", () => {
    expect(zonedToUtc("2026-12-28", "10:00")).toBe("2026-12-28T09:00:00.000Z");
    expect(zonedToUtc("2026-07-15", "10:00")).toBe("2026-07-15T08:00:00.000Z");
  });

  it("handles the DST switch days", () => {
    expect(zonedToUtc("2026-03-29", "09:00")).toBe("2026-03-29T07:00:00.000Z");
    expect(zonedToUtc("2026-10-25", "09:00")).toBe("2026-10-25T08:00:00.000Z");
  });

  it("round-trips UTC to local", () => {
    expect(utcToZoned("2026-12-28T23:30:00Z")).toEqual({ date: "2026-12-29", time: "00:30" });
    expect(todayIso("Europe/Belgrade", Date.parse("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });

  it("does date arithmetic", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(startOfWeek("2026-12-28")).toBe("2026-12-28");
    expect(startOfWeek("2027-01-03")).toBe("2026-12-28");
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(formatDayLong("2026-12-28")).toBe("Ponedeljak, 28. decembar");
  });
});
