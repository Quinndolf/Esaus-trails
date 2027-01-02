/**
 * Five years of daily weather for the land on the map (Open-Meteo's free archive, no key): how often it
 * pours, how wet the last month has been compared with the same month in past years, and whether a
 * soaking just happened. Heavy rain fills creeks, closes crossings and turns low ground to mud, which
 * moves deer; a dry spell pulls them to water. Best-effort: any failure returns null.
 */
type Fetch = typeof fetch;
interface Box { west: number; south: number; east: number; north: number }
interface Daily { time?: string[]; precipitation_sum?: (number | null)[] }

const HEAVY_MM = 25.4; // an inch in a day
const YEARS = 5;

export function climateLine(d: Daily | null | undefined, today: string): string | null {
  const time = d?.time, rain = d?.precipitation_sum;
  if (!Array.isArray(time) || !Array.isArray(rain) || time.length < 365) return null;
  const n = Math.min(time.length, rain.length);
  const mm = (i: number) => (Number.isFinite(rain[i]) ? (rain[i] as number) : 0);
  const years = n / 365;
  let heavy = 0;
  for (let i = 0; i < n; i++) if (mm(i) >= HEAVY_MM) heavy++;
  const perYear = Math.round((heavy / years) * 10) / 10;
  const sum = (from: number, to: number) => {
    let s = 0;
    for (let i = Math.max(0, from); i < to; i++) s += mm(i);
    return s;
  };
  const last30 = sum(n - 30, n);
  // The same 30-day window in each earlier year is the yardstick for "wet" or "dry".
  const past: number[] = [];
  for (let y = 1; y < Math.floor(years); y++) past.push(sum(n - 30 - y * 365, n - y * 365));
  const normal = past.length ? past.reduce((a, b) => a + b, 0) / past.length : null;
  const last3 = sum(n - 3, n);
  const parts = [`${perYear} heavy-rain days a year (an inch or more) over the last ${Math.round(years)} years`];
  if (normal && normal > 5) {
    const ratio = last30 / normal;
    const word = ratio > 1.4 ? "wetter than usual" : ratio < 0.6 ? "drier than usual" : "about normal";
    parts.push(`the past 30 days were ${word} (${(last30 / 25.4).toFixed(1)} in of rain)`);
  }
  let tail = "";
  if (last3 >= HEAVY_MM) tail = " It just soaked this ground: creeks run high, low spots are mud, and deer move off the wet bottoms and crossings.";
  return `Weather history (Open-Meteo, as of ${today}): ${parts.join("; ")}.${tail}`;
}

/** 0-1: how soaked the ground is. The last 3 days count fully, days 4 to 7 count half; 50 mm (about 2 in) is a full soaking. */
export function wetnessFrom(d: Daily | null | undefined): number {
  const rain = d?.precipitation_sum;
  if (!Array.isArray(rain) || rain.length < 7) return 0;
  const n = rain.length;
  const mm = (i: number) => (Number.isFinite(rain[i]) ? (rain[i] as number) : 0);
  let w = 0;
  for (let i = n - 3; i < n; i++) w += mm(i);
  for (let i = n - 7; i < n - 3; i++) w += mm(i) * 0.5;
  return Math.round(Math.min(1, w / 50) * 100) / 100;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

// One land, many taps: keep each answer for 6 hours so the free archive isn't asked again on every tap.
const cache = new Map<string, { at: number; note: string | null; wetness: number }>();

export async function fetchClimateNote(b: Box, f: Fetch, now = new Date()): Promise<string | null> {
  return (await fetchClimate(b, f, now)).note;
}

export async function fetchClimate(b: Box, f: Fetch, now = new Date()): Promise<{ note: string | null; wetness: number }> {
  const key = `${((b.north + b.south) / 2).toFixed(2)},${((b.east + b.west) / 2).toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < 6 * 3600 * 1000) return hit;
  const got = await read(b, f, now);
  if (got.note) cache.set(key, { at: now.getTime(), ...got });
  return got;
}

async function read(b: Box, f: Fetch, now: Date): Promise<{ note: string | null; wetness: number }> {
  try {
    const end = new Date(now.getTime() - 2 * 86400000); // the archive trails real time by a couple of days
    const start = new Date(end.getTime() - YEARS * 365 * 86400000);
    const lat = ((b.north + b.south) / 2).toFixed(3);
    const lng = ((b.east + b.west) / 2).toFixed(3);
    const url =
      `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lng}` +
      `&start_date=${iso(start)}&end_date=${iso(end)}&daily=precipitation_sum&precipitation_unit=mm&timezone=auto`;
    const res = await Promise.race([f(url, { headers: { "user-agent": "esaus-trails (hunting map)" } }), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
    if (!res || !res.ok) return { note: null, wetness: 0 };
    const body = (await res.json()) as { daily?: Daily };
    return { note: climateLine(body.daily, iso(end)), wetness: wetnessFrom(body.daily) };
  } catch {
    return { note: null, wetness: 0 };
  }
}
