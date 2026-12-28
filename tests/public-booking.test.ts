import { describe, expect, it } from "vitest";
import { parsePublicBarbers } from "../src/data/barbers";
import { calBookingUrl, chooseBarber, fetchPublicSlots, mergeAvailability } from "../src/lib/calAvailability";

const BARBERS_JSON = JSON.stringify([
  { name: "Sanja", calUsername: "aleksandar-hadzibabic-avpfp1" },
  { name: "Anita", calUsername: "aleksandar-hadzibabic-yccomr" },
]);

describe("parsePublicBarbers", () => {
  it("reads names and Cal.com usernames from VITE_CAL_BARBERS", () => {
    expect(parsePublicBarbers(BARBERS_JSON, "ignored")).toEqual([
      { id: "sanja", name: "Sanja", calUsername: "aleksandar-hadzibabic-avpfp1" },
      { id: "anita", name: "Anita", calUsername: "aleksandar-hadzibabic-yccomr" },
    ]);
  });

  it("falls back to the single VITE_CAL_USERNAME", () => {
    expect(parsePublicBarbers(undefined, "sanjam")).toEqual([{ id: "studio", name: "", calUsername: "sanjam" }]);
    expect(parsePublicBarbers("not json", "sanjam")).toHaveLength(1);
    expect(parsePublicBarbers("[]", "")).toEqual([]);
  });

  it("skips invalid entries and accepts full cal.com links", () => {
    const parsed = parsePublicBarbers(
      JSON.stringify([
        { name: "Sanja", calUsername: "https://cal.com/sanja-m/" },
        { name: "", calUsername: "x" },
        { name: "Bad", calUsername: "has space" },
        { name: "Sanja", calUsername: "drugi" },
        { name: "Dupla", calUsername: "sanja-m" },
      ]),
      undefined,
    );
    expect(parsed).toEqual([
      { id: "sanja", name: "Sanja", calUsername: "sanja-m" },
      { id: "sanja-2", name: "Sanja", calUsername: "drugi" },
    ]);
  });
});

describe("calBookingUrl", () => {
  it("builds the barber's service link, optionally with a preselected slot", () => {
    expect(calBookingUrl("sanja-m", "fade")).toBe("https://cal.com/sanja-m/fade");
    expect(calBookingUrl("sanja-m", "fade", { embed: true, startUtc: "2026-12-29T23:30:00.000Z" })).toBe(
      "https://cal.com/sanja-m/fade?embed=true&theme=dark&month=2026-12&date=2026-12-30&slot=2026-12-29T23%3A30%3A00.000Z",
    );
  });
});

describe("public availability", () => {
  it("fetches slots without an API key and groups them by shop-local day", async () => {
    let seen: { url: string; headers: Record<string, string> } | null = null;
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      seen = { url, headers: init?.headers as Record<string, string> };
      return new Response(
        JSON.stringify({
          data: {
            "2026-12-29": [{ start: "2026-12-29T09:00:00.000+01:00" }, { start: "2026-12-29T09:30:00.000+01:00" }],
            "2026-12-30": [{ start: "2026-12-30T10:00:00.000+01:00" }],
          },
        }),
      );
    }) as unknown as typeof fetch;
    const days = await fetchPublicSlots("sanja-m", "fade", "2026-12-29", "2027-01-11", { fetchImpl });
    expect(days).toEqual({
      "2026-12-29": ["2026-12-29T08:00:00.000Z", "2026-12-29T08:30:00.000Z"],
      "2026-12-30": ["2026-12-30T09:00:00.000Z"],
    });
    const url = new URL(seen!.url);
    expect(url.pathname).toBe("/v2/slots");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ username: "sanja-m", eventTypeSlug: "fade", timeZone: "Europe/Belgrade" });
    expect(seen!.headers).toEqual({ "cal-api-version": "2024-09-04" });
  });

  it("merges barbers' times and assigns the less busy free barber", () => {
    const perBarber = [
      { barberId: "sanja", days: { "2026-12-29": ["2026-12-29T08:00:00.000Z"] } },
      { barberId: "anita", days: { "2026-12-29": ["2026-12-29T08:00:00.000Z", "2026-12-29T09:00:00.000Z", "2026-12-29T10:00:00.000Z"] } },
    ];
    const merged = mergeAvailability(perBarber);
    expect(merged["2026-12-29"].map((s) => [s.time, s.barberIds])).toEqual([
      ["09:00", ["sanja", "anita"]],
      ["10:00", ["anita"]],
      ["11:00", ["anita"]],
    ]);
    expect(chooseBarber(merged["2026-12-29"][0], perBarber, "2026-12-29")).toBe("anita");
    expect(chooseBarber(merged["2026-12-29"][1], perBarber, "2026-12-29")).toBe("anita");
  });

  it("alternates between equally busy barbers for any slot length", () => {
    const starts = ["2026-12-29T08:00:00.000Z", "2026-12-29T08:20:00.000Z"];
    const perBarber = [
      { barberId: "sanja", days: { "2026-12-29": starts } },
      { barberId: "anita", days: { "2026-12-29": starts } },
    ];
    const [first, second] = mergeAvailability(perBarber)["2026-12-29"];
    const picks = [chooseBarber(first, perBarber, "2026-12-29"), chooseBarber(second, perBarber, "2026-12-29")];
    expect(new Set(picks)).toEqual(new Set(["sanja", "anita"]));
  });
});
