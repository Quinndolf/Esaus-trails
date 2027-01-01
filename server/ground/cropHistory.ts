import { fetchCrops } from "./vegetation";

/**
 * What the USDA Cropland Data Layer says grew on this land in each of the last few years. Deer follow the
 * food: a field in corn this year was probably beans last year, and a field that sat in hay for years is
 * a steady green bite. Best-effort: a year that fails is skipped, and no crops means no line.
 */
interface Box { west: number; south: number; east: number; north: number }
export interface YearCells { year: number; cells: number[] }

const NAMES: Record<number, string> = { 1: "corn", 4: "sorghum", 5: "soybeans", 24: "winter wheat", 36: "alfalfa", 37: "hay", 61: "fallow", 176: "pasture" };

export function cropHistoryLine(years: YearCells[]): string | null {
  const parts: string[] = [];
  for (const { year, cells } of [...years].sort((a, b) => b.year - a.year)) {
    if (!cells.length) continue;
    const counts = new Map<number, number>();
    for (const c of cells) if (NAMES[c]) counts.set(c, (counts.get(c) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (top.length) parts.push(`${year}: ${top.map(([c, n]) => `${NAMES[c]} ${Math.round((100 * n) / cells.length)}%`).join(", ")}`);
  }
  if (!parts.length) return null;
  const sorted = [...years].sort((a, b) => b.year - a.year);
  const share = (y: YearCells | undefined, code: number) => (y && y.cells.length ? y.cells.filter((c) => c === code).length / y.cells.length : 0);
  let rotate = "";
  if (share(sorted[0], 1) >= 0.1) rotate = " Crop rotation: corn from last year usually goes to soybeans this year, so the food moves to a different field.";
  else if (share(sorted[0], 5) >= 0.1) rotate = " Crop rotation: soybeans from last year usually go to corn this year, so the food moves to a different field.";
  return `Crop history (USDA CDL, by year): ${parts.join("; ")}.${rotate}`;
}

type Getter = (b: Box, year: number) => Promise<number[]>;

export async function fetchCropHistoryNote(
  b: Box,
  get: Getter = (box, year) => fetchCrops(box, fetch, 16, 16, year),
  thisYear = new Date().getFullYear(),
): Promise<string | null> {
  const years = [thisYear - 1, thisYear - 2, thisYear - 3];
  const got = await Promise.all(
    years.map((year) =>
      Promise.race([get(b, year), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("slow")), 6000))])
        .then((cells): YearCells => ({ year, cells }))
        .catch(() => null),
    ),
  );
  return cropHistoryLine(got.filter((y): y is YearCells => y !== null));
}
