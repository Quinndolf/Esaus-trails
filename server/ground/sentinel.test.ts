import { describe, expect, it } from "vitest";
import { lonLatToUtm, ndviLine, pickWindow } from "./sentinel";

describe("UTM", () => {
  it("puts Monroe County KY in zone 16, about 6.3 x 10^5 m east and 4.15 x 10^6 m north", () => {
    const [e, n] = lonLatToUtm(-85.5, 37.5, 16);
    expect(e).toBeGreaterThan(620000);
    expect(e).toBeLessThan(650000);
    expect(n).toBeGreaterThan(4_140_000);
    expect(n).toBeLessThan(4_170_000);
  });
  it("is exactly 500000 east on the zone's centre meridian", () => {
    expect(lonLatToUtm(-87, 40, 16)[0]).toBeCloseTo(500000, 0);
  });
});

describe("pickWindow", () => {
  it("turns a map box into a pixel window on a north-up raster", () => {
    // Raster origin at (600000, 4160000), 10 m pixels, y going down.
    const w = pickWindow({ west: -85.52, south: 37.49, east: -85.49, north: 37.51 }, 16, [600000 - 5000, 4160000], [10, -10]);
    expect(w.right).toBeGreaterThan(w.left);
    expect(w.bottom).toBeGreaterThan(w.top);
  });
});

describe("ndviLine", () => {
  it("describes how much is green and how much is bare, with the scene date", () => {
    const cells = [...Array(60).fill(0.7), ...Array(40).fill(0.1)];
    const l = ndviLine(cells, "2026-12-22")!;
    expect(l).toMatch(/Dec/);
    expect(l).toMatch(/60%/);
    expect(l).toMatch(/40%/);
  });
  it("says nothing with no valid pixels", () => {
    expect(ndviLine([], "2026-12-22")).toBeNull();
    expect(ndviLine([NaN, NaN], "2026-12-22")).toBeNull();
  });
});
