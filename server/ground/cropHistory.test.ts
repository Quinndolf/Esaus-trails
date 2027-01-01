import { describe, expect, it } from "vitest";
import { cropHistoryLine, fetchCropHistoryNote } from "./cropHistory";

const CORN = 1, SOY = 5, HAY = 37, NONE = 0;

describe("crop history on the land", () => {
  it("lists what grew each year and the share of the map", () => {
    const line = cropHistoryLine([
      { year: 2025, cells: [CORN, CORN, SOY, NONE] },
      { year: 2024, cells: [SOY, SOY, HAY, NONE] },
    ])!;
    expect(line).toMatch(/2025.*corn 50%.*soybeans 25%/);
    expect(line).toMatch(/2024.*soybeans 50%/);
  });
  it("warns that last year's corn is likely beans this year", () => {
    const line = cropHistoryLine([
      { year: 2025, cells: [CORN, CORN, CORN, NONE] },
      { year: 2024, cells: [SOY, SOY, SOY, NONE] },
    ])!;
    expect(line).toMatch(/rotat/i);
  });
  it("says nothing when no crops were mapped", () => {
    expect(cropHistoryLine([{ year: 2025, cells: [0, 0, 0] }])).toBeNull();
    expect(cropHistoryLine([])).toBeNull();
  });
  it("skips a year that fails and keeps the rest", async () => {
    const get = async (_b: unknown, year: number) => {
      if (year === 2024) throw new Error("down");
      return [CORN, SOY];
    };
    const note = await fetchCropHistoryNote({ west: 0, south: 0, east: 1, north: 1 }, get, 2026);
    expect(note).toMatch(/2025/);
    expect(note).not.toMatch(/2024/);
  });
});
