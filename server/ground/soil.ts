/**
 * USDA soil survey (Soil Data Access), free with no key. One query over the visible map gives the soil map
 * units on it; this turns them into one plain line for Esau: how well the ground drains, where farmland
 * soils are (food plots, crop fields), and wet or hydric ground. Best-effort: any failure returns null.
 * Units are counted, not area-weighted, so this says what soils are on the map, not how much of each.
 */
type Fetch = typeof fetch;
interface Box { west: number; south: number; east: number; north: number }

export function soilQuery(b: Box): string {
  const ring = [[b.west, b.south], [b.east, b.south], [b.east, b.north], [b.west, b.north], [b.west, b.south]].map(([x, y]) => `${x} ${y}`).join(", ");
  return (
    "SELECT mu.mukey, mu.muname, mu.farmlndcl, c.comppct_r, c.compname, c.drainagecl, c.hydricrating, c.slope_r " +
    `FROM SDA_Get_Mukey_from_intersection_with_WktWgs84('polygon((${ring}))') k ` +
    "INNER JOIN mapunit mu ON mu.mukey = k.mukey " +
    "INNER JOIN component c ON c.mukey = mu.mukey AND c.majcompflag = 'Yes'"
  );
}

const lower = (s: unknown) => String(s ?? "").toLowerCase();

export function soilLine(table: (string | null)[][] | null | undefined): string | null {
  if (!Array.isArray(table) || table.length < 2) return null;
  const [head, ...rows] = table;
  const col = (n: string) => head!.indexOf(n);
  const [iFarm, iName, iDrain, iHydric, iPct] = ["farmlndcl", "compname", "drainagecl", "hydricrating", "comppct_r"].map(col);
  if ([iFarm, iName, iDrain].some((i) => i! < 0)) return null;
  const units = rows.filter((r) => r[iDrain!] != null || r[iFarm!] != null);
  if (!units.length) return null;
  const drained = units.filter((r) => /^(well|excessively|somewhat excessively)/.test(lower(r[iDrain!]))).length;
  const wet = units.filter((r) => /poorly|very poorly/.test(lower(r[iDrain!])) || lower(r[iHydric!]) === "yes").length;
  const prime = units.filter((r) => /prime farmland/.test(lower(r[iFarm!])) && !/not prime/.test(lower(r[iFarm!]))).length;
  const names = new Map<string, number>();
  for (const r of units) names.set(String(r[iName!]), (names.get(String(r[iName!])) ?? 0) + Number(r[iPct!] ?? 0));
  const top = [...names.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => n);
  const parts = [`Soils on this map (USDA): ${drained} of ${units.length} soil types are well drained`];
  if (prime) parts.push(`${prime} are prime farmland soil, where crops and food plots do well`);
  if (wet) parts.push(`${wet} are wet or hydric ground`);
  return `${parts.join("; ")}. Main soils: ${top.join(", ")}.`;
}

export async function fetchSoilNote(b: Box, f: Fetch): Promise<string | null> {
  try {
    const res = await f("https://sdmdataaccess.sc.egov.usda.gov/Tabular/post.rest", {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "esaus-trails (hunting map)" },
      body: JSON.stringify({ format: "JSON+COLUMNNAME", query: soilQuery(b) }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return soilLine(((await res.json()) as { Table?: (string | null)[][] }).Table);
  } catch {
    return null;
  }
}
