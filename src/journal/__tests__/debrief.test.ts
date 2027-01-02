import { describe, expect, it } from "vitest";
import type { Analysis, Crossing } from "../analyze";
import { debriefLines } from "../debrief";

const base: Analysis = { distanceYd: 900, durationMin: 95, sits: [] };
const ctx = { species: "whitetail" as const, weapon: "bow" as const };
const cross: Crossing = { at: 0, lngLat: [-85.7, 36.75], what: "bed", yards: 120 };

describe("debriefLines", () => {
  it("names the bed, the yards and your scent for a crossing", () => {
    const l = debriefLines(base, ctx, [cross]).filter((x) => /bed/.test(x));
    expect(l).toHaveLength(1);
    expect(l[0]).toContain("120 yd");
    expect(l[0]).toContain("your scent");
  });
  it("says clean walk when nothing was crossed", () => {
    const l = debriefLines(base, ctx, []);
    expect(l.filter((x) => /clean walk/i.test(x))).toHaveLength(1);
  });
  it("mentions the longest sit in minutes", () => {
    const l = debriefLines({ ...base, sits: [{ lngLat: [0, 0], minutes: 42, start: 0 }] }, ctx, []);
    expect(l.join(" ")).toContain("42 minutes");
  });
  it("never mentions photos or notes", () => {
    const all = debriefLines({ ...base, sits: [{ lngLat: [0, 0], minutes: 20, start: 0 }] }, ctx, [cross, { ...cross, what: "trail" }]).join(" ");
    expect(all).not.toMatch(/photo|note/i);
  });
});

describe("walk-in line", () => {
  const walk = { at: Date.UTC(2027, 0, 2, 11, 0), from: [-85.7, 36.75] as [number, number], headingDeg: 45, yards: 240, scentAhead: true };
  it("says where you walked and warns when the wind sent your scent ahead", () => {
    const l = debriefLines(base, ctx, [], true, walk).join(" ");
    expect(l).toContain("240 yd northeast");
    expect(l).toMatch(/scent ahead/);
  });
  it("just states the walk when the wind was fine or unknown", () => {
    const l = debriefLines(base, ctx, [], true, { ...walk, scentAhead: false }).join(" ");
    expect(l).toContain("240 yd northeast");
    expect(l).not.toMatch(/scent ahead/);
  });
});
