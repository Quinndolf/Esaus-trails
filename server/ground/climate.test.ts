import { describe, expect, it } from "vitest";
import { climateLine, fetchClimateNote, wetnessFrom } from "./climate";

const box = { west: -85.52, south: 37.49, east: -85.49, north: 37.51 };

function series(days: number, rain: (i: number) => number, end = "2027-01-01") {
  const out: { time: string[]; precipitation_sum: number[]; temperature_2m_mean: number[] } = { time: [], precipitation_sum: [], temperature_2m_mean: [] };
  const endMs = Date.parse(`${end}T12:00:00Z`);
  for (let i = days - 1; i >= 0; i--) {
    out.time.push(new Date(endMs - i * 86400000).toISOString().slice(0, 10));
    out.precipitation_sum.push(rain(days - 1 - i));
    out.temperature_2m_mean.push(10);
  }
  return out;
}

describe("years of weather on the property", () => {
  it("counts heavy-rain days (an inch or more) and the past month against normal", () => {
    const d = series(365 * 5, (i) => (i % 100 === 0 ? 30 : 2));
    const line = climateLine(d, "2027-01-01")!;
    expect(line).toMatch(/heavy-rain days/);
    expect(line).toMatch(/past 30 days/i);
  });
  it("flags a soaking in the last week", () => {
    const d = series(365 * 5, (i) => (i >= 365 * 5 - 3 ? 40 : 2));
    expect(climateLine(d, "2027-01-01")).toMatch(/creeks|soaked|saturated/i);
  });
  it("scores how soaked the ground is from the last week of rain", () => {
    expect(wetnessFrom(series(30, () => 0))).toBe(0);
    expect(wetnessFrom(series(30, (i) => (i >= 27 ? 25 : 0)))).toBe(1);
    const mid = wetnessFrom(series(30, (i) => (i === 29 ? 20 : 0)));
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.6);
    expect(wetnessFrom(null as never)).toBe(0);
  });
  it("says nothing for a short or bad answer", () => {
    expect(climateLine(series(10, () => 1), "2027-01-01")).toBeNull();
    expect(climateLine(null as never, "2027-01-01")).toBeNull();
  });
  it("asks the archive once for the box centre and returns the line", async () => {
    let url = "";
    const f = (async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ daily: series(365 * 5, () => 2) }), { status: 200 });
    }) as unknown as typeof fetch;
    const note = await fetchClimateNote(box, f, new Date("2027-01-01T12:00:00Z"));
    expect(url).toContain("archive-api.open-meteo.com");
    expect(url).toContain("latitude=37.5");
    expect(note).toMatch(/Weather history/);
  });
  it("returns null when the archive fails", async () => {
    const f = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    expect(await fetchClimateNote(box, f)).toBeNull();
  });
});
