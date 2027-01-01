import { describe, expect, it } from "vitest";
import { soilQuery, soilLine, fetchSoilNote } from "./soil";

const box = { west: -85.52, south: 37.49, east: -85.49, north: 37.51 };
const head = ["mukey", "muname", "farmlndcl", "comppct_r", "compname", "drainagecl", "hydricrating", "slope_r"];
const row = (mukey: string, farm: string, pct: string, name: string, drain: string | null, hydric = "No", slope = "8") => [mukey, `${name} silt loam`, farm, pct, name, drain, hydric, slope];

describe("soil read", () => {
  it("builds a USDA query over the box", () => {
    const q = soilQuery(box);
    expect(q).toContain("SDA_Get_Mukey_from_intersection_with_WktWgs84");
    expect(q).toContain("-85.52 37.49");
    expect(q).toContain("majcompflag = 'Yes'");
  });
  it("describes drainage, farmland and wet ground in plain words", () => {
    const table = [head,
      row("1", "All areas are prime farmland", "75", "Crider", "Well drained", "No", "4"),
      row("2", "Not prime farmland", "65", "Caneyville", "Well drained", "No", "25"),
      row("3", "Not prime farmland", "85", "Nolin", "Somewhat poorly drained", "Yes", "1"),
    ];
    const line = soilLine(table)!;
    expect(line).toMatch(/well drained/i);
    expect(line).toMatch(/prime farmland/i);
    expect(line).toMatch(/wet|hydric/i);
    expect(line).toMatch(/Crider/);
  });
  it("says nothing for an empty or bad answer", () => {
    expect(soilLine([head])).toBeNull();
    expect(soilLine(null as never)).toBeNull();
  });
  it("returns null quietly when the service is down", async () => {
    const f = (async () => new Response("no", { status: 503 })) as unknown as typeof fetch;
    expect(await fetchSoilNote(box, f)).toBeNull();
  });
  it("reads the service's JSON table", async () => {
    const f = (async () => new Response(JSON.stringify({ Table: [head, row("1", "All areas are prime farmland", "75", "Crider", "Well drained")] }))) as unknown as typeof fetch;
    expect(await fetchSoilNote(box, f)).toMatch(/Crider/);
  });
});
