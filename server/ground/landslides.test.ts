import { describe, expect, it } from "vitest";
import { landslideLine, fetchLandslideNote } from "./landslides";

describe("landslide history", () => {
  it("says how many slides are mapped and the latest failure", () => {
    const line = landslideLine({ points: 4, lidar: 2, years: [1998, 2022, 2025] })!;
    expect(line).toMatch(/Landslides/);
    expect(line).toMatch(/6 mapped/);
    expect(line).toMatch(/2025/);
    expect(line).toMatch(/steep|slope/i);
  });
  it("stays quiet when none are mapped", () => {
    expect(landslideLine({ points: 0, lidar: 0, years: [] })).toBeNull();
  });
  it("queries the survey for the box and reads the counts", async () => {
    const urls: string[] = [];
    const f = (async (u: string) => {
      urls.push(u);
      if (u.includes("MapServer/0/query") && u.includes("returnCountOnly")) return new Response(JSON.stringify({ count: 3 }), { status: 200 });
      if (u.includes("MapServer/2/query")) return new Response(JSON.stringify({ count: 1 }), { status: 200 });
      return new Response(JSON.stringify({ features: [{ attributes: { FailureYear: 2022 } }, { attributes: { FailureYear: null } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const note = await fetchLandslideNote({ west: -83, south: 37, east: -82.99, north: 37.01 }, f);
    expect(urls.every((u) => u.includes("kgs.uky.edu"))).toBe(true);
    expect(note).toMatch(/4 mapped/);
    expect(note).toMatch(/2022/);
  });
  it("returns null on failure", async () => {
    const bad = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
    expect(await fetchLandslideNote({ west: -83, south: 37, east: -82.99, north: 37.01 }, bad)).toBeNull();
  });
});
