import { describe, expect, it } from "vitest";
import { destination, type LngLat } from "../../map/geo";
import type { Track, TrackPoint } from "../../tools/types";
import { analyzeTrack, scentCrossings, walkIn } from "../analyze";

const START: LngLat = [-85.7, 36.75];
const pt = (lngLat: LngLat, sec: number): TrackPoint => ({ lngLat, time: sec * 1000, altitude: null });
const track = (points: TrackPoint[]): Track => ({ id: "t", name: "t", points, startedAt: points[0]?.time ?? 0, endedAt: points.at(-1)?.time ?? 0, distance: 0 });

describe("analyzeTrack", () => {
  it("measures a straight 100 m walk as about 109 yd", () => {
    const pts = Array.from({ length: 11 }, (_, i) => pt(destination(START, 90, i * 10), i * 10));
    const a = analyzeTrack(track(pts));
    expect(a.distanceYd).toBeGreaterThan(107);
    expect(a.distanceYd).toBeLessThan(111);
    expect(a.durationMin).toBeCloseTo(100 / 60, 1);
    expect(a.sits).toEqual([]);
  });
  it("counts 6 minutes within 15 yd as a sit and 4 minutes as not", () => {
    const still = (min: number, base: number) => Array.from({ length: min + 1 }, (_, i) => pt(destination(START, 0, (i % 2) * 3), base + i * 60));
    expect(analyzeTrack(track(still(6, 0))).sits).toHaveLength(1);
    expect(analyzeTrack(track(still(6, 0))).sits[0]!.minutes).toBeGreaterThanOrEqual(6);
    expect(analyzeTrack(track(still(4, 0))).sits).toEqual([]);
  });
  it("ignores a 1 km GPS jump with a 1 s gap", () => {
    const a = analyzeTrack(track([pt(START, 0), pt(destination(START, 0, 1000), 1), pt(destination(START, 0, 10), 20)]));
    expect(a.distanceYd).toBeLessThan(40);
  });
  it("returns zeros for 0 or 1 point and missing times", () => {
    expect(analyzeTrack(track([])).distanceYd).toBe(0);
    expect(analyzeTrack(track([pt(START, 0)])).durationMin).toBe(0);
    const noTime = track([{ lngLat: START, time: NaN, altitude: null }, { lngLat: destination(START, 0, 50), time: NaN, altitude: null }]);
    expect(() => analyzeTrack(noTime)).not.toThrow();
    expect(analyzeTrack(noTime).sits).toEqual([]);
  });
});

describe("scentCrossings", () => {
  const bed = destination(START, 90, 100); // east of the hunter, ~109 yd
  const t = track([pt(START, 0), pt(destination(START, 0, 1), 60)]);
  it("flags scent blowing toward a bed within 150 yd", () => {
    // wind from the west (270) carries scent east toward the bed
    const c = scentCrossings(t, { windFromDeg: () => 270, beds: [bed], trails: [] });
    expect(c).toHaveLength(1);
    expect(c[0]!.what).toBe("bed");
    expect(c[0]!.yards).toBeGreaterThan(100);
  });
  it("flags nothing when the wind carries scent the other way", () => {
    expect(scentCrossings(t, { windFromDeg: () => 90, beds: [bed], trails: [] })).toEqual([]);
  });
  it("flags nothing when the wind reading is missing (NaN)", () => {
    expect(scentCrossings(t, { windFromDeg: () => NaN, beds: [bed], trails: [] })).toEqual([]);
  });
  it("flags nothing when the bed is past 150 yd", () => {
    expect(scentCrossings(t, { windFromDeg: () => 270, beds: [destination(START, 90, 300)], trails: [] })).toEqual([]);
  });
});

describe("recording gaps", () => {
  const gapPt = (lngLat: LngLat, sec: number): TrackPoint => ({ ...pt(lngLat, sec), gap: true });
  it("does not count the jump across a gap as distance", () => {
    const a = analyzeTrack(track([pt(START, 0), pt(destination(START, 0, 10), 20), gapPt(destination(START, 0, 800), 3600), pt(destination(START, 0, 810), 3620)]));
    expect(a.distanceYd).toBeLessThan(30);
  });
  it("does not stretch a sit across a gap", () => {
    const still = (base: number, gap: boolean): TrackPoint => (gap ? gapPt(START, base) : pt(START, base));
    const a = analyzeTrack(track([still(0, false), still(60, false), still(3 * 3600, true), still(3 * 3600 + 60, false)]));
    expect(a.sits).toEqual([]);
  });
});

describe("walkIn", () => {
  it("reads where and which way the hunter walked in to their first sit, and whether the wind carried scent ahead", () => {
    const walk = Array.from({ length: 11 }, (_, i) => pt(destination(START, 45, i * 20), i * 20)); // 200 m northeast
    const end = destination(START, 45, 200);
    const sit = Array.from({ length: 8 }, (_, i) => pt(end, 200 + i * 60));
    const w = walkIn(track([...walk, ...sit]), 225); // wind FROM the southwest blows toward the northeast: ahead of the hunter
    expect(w).not.toBeNull();
    expect(w!.headingDeg).toBeGreaterThan(40);
    expect(w!.headingDeg).toBeLessThan(50);
    expect(w!.yards).toBeGreaterThan(210);
    expect(w!.scentAhead).toBe(true);
    expect(walkIn(track([...walk, ...sit]), 45)!.scentAhead).toBe(false);
    expect(walkIn(track([...walk, ...sit]), null)!.scentAhead).toBeNull();
  });
  it("is null when there is no real walk to read", () => {
    expect(walkIn(track([pt(START, 0), pt(destination(START, 0, 5), 30)]), 0)).toBeNull();
    expect(walkIn(track([]), 0)).toBeNull();
  });
});
