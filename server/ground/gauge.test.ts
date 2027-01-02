import { describe, expect, it } from "vitest";
import { gaugeLine, nearestSite, parseSites, fetchGaugeNote } from "./gauge";

const RDB = [
  "#comment",
  "agency_cd\tsite_no\tstation_nm\tsite_tp_cd\tdec_lat_va\tdec_long_va",
  "5s\t15s\t50s\t7s\t16s\t16s",
  "USGS\t01\tFAR CREEK NEAR X, KY\tST\t36.90\t-85.30",
  "USGS\t02\tNEAR CREEK AT Y, KY\tST\t36.71\t-85.51",
].join("\n");

describe("creek gauge history", () => {
  it("reads sites and picks the nearest", () => {
    const sites = parseSites(RDB);
    expect(sites).toHaveLength(2);
    expect(nearestSite(sites, 36.7, -85.5)?.id).toBe("02");
    expect(nearestSite([], 36.7, -85.5)).toBeNull();
  });
  it("names the biggest flood and counts high-water days", () => {
    const days = Array.from({ length: 400 }, (_, i) => ({ date: new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10), cfs: i === 100 ? 5000 : i === 300 ? 2000 : 100 }));
    const line = gaugeLine({ id: "02", name: "NEAR CREEK AT Y, KY", lat: 0, lng: 0 }, 2.4, days)!;
    expect(line).toMatch(/Near Creek At Y/i);
    expect(line).toMatch(/2.4 mi/);
    expect(line).toMatch(/2024-04-10/);
    expect(line).toMatch(/2 high-water days/);
  });
  it("says nothing for too little data", () => {
    expect(gaugeLine({ id: "1", name: "X", lat: 0, lng: 0 }, 1, [{ date: "2024-01-01", cfs: 3 }])).toBeNull();
  });
  it("finds the site, then its flows, and survives failures", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => {
      urls.push(u);
      if (u.includes("/site/")) return new Response(RDB, { status: 200 });
      const vals = Array.from({ length: 400 }, (_, i) => ({ value: String(i === 50 ? 900 : 100), dateTime: new Date(Date.UTC(2024, 0, 1 + i)).toISOString() }));
      return new Response(JSON.stringify({ value: { timeSeries: [{ values: [{ value: vals }] }] } }), { status: 200 });
    }) as unknown as typeof fetch;
    const note = await fetchGaugeNote({ west: -85.52, south: 36.69, east: -85.49, north: 36.71 }, f, 1000);
    expect(note).toMatch(/gauge/i);
    expect(urls.some((u) => u.includes("waterservices.usgs.gov"))).toBe(true);
    const bad = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    expect(await fetchGaugeNote({ west: -85.6, south: 36.6, east: -85.5, north: 36.7 }, bad, 1000)).toBeNull();
  });
});
