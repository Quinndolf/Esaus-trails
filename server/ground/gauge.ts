/**
 * Past creek levels for the land on the map: the nearest active USGS stream gauge (free, no key), its biggest
 * flood in the last five years and how many high-water days it had. A creek that has gone over its banks
 * closes crossings and pushes deer to high ground. Best-effort: any failure returns null.
 */
type Fetch = typeof fetch;
interface Box { west: number; south: number; east: number; north: number }
export interface Site { id: string; name: string; lat: number; lng: number }
export interface Day { date: string; cfs: number }

export function parseSites(rdb: string): Site[] {
  const rows = rdb.split("\n").filter((l) => l && !l.startsWith("#"));
  if (rows.length < 3) return [];
  const head = rows[0]!.split("\t");
  const [iId, iName, iLat, iLng] = ["site_no", "station_nm", "dec_lat_va", "dec_long_va"].map((c) => head.indexOf(c));
  if ([iId, iName, iLat, iLng].some((i) => i! < 0)) return [];
  const out: Site[] = [];
  for (const r of rows.slice(2)) {
    const c = r.split("\t");
    const lat = Number(c[iLat!]), lng = Number(c[iLng!]);
    if (c[iId!] && Number.isFinite(lat) && Number.isFinite(lng)) out.push({ id: c[iId!]!, name: c[iName!] ?? "", lat, lng });
  }
  return out;
}

const miles = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const dy = (lat2 - lat1) * 69, dx = (lng2 - lng1) * 69 * Math.cos((lat1 * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

export function nearestSite(sites: Site[], lat: number, lng: number): Site | null {
  let best: Site | null = null, bd = Infinity;
  for (const s of sites) {
    const d = miles(lat, lng, s.lat, s.lng);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bKy\b/, "KY");

export function gaugeLine(site: Site, distMi: number, days: Day[]): string | null {
  if (days.length < 200) return null;
  const sorted = days.map((d) => d.cfs).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  if (!(median > 0)) return null;
  let peak = days[0]!;
  for (const d of days) if (d.cfs > peak.cfs) peak = d;
  const high = days.filter((d) => d.cfs >= median * 5);
  const last = high.length ? high[high.length - 1]!.date : null;
  return (
    `Creek gauge (USGS ${title(site.name)}, ${distMi.toFixed(1)} mi away): highest flow in ${Math.round(days.length / 365)} years was ${peak.date} ` +
    `(${Math.round(peak.cfs / median)}x the usual flow); ${high.length} high-water days (5x usual or more)${last ? `, the last on ${last}` : ""}. ` +
    "Over its banks, creeks close crossings and push deer to higher ground."
  );
}

const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error("slow")), ms))]);

// USGS can take 10 s or more. The first tap waits only a few seconds and moves on; the lookup keeps going and
// the next tap for the same land gets the answer. Kept a day: a creek's five-year history barely changes.
const cache = new Map<string, { at: number; note: string | null }>();
const inflight = new Map<string, Promise<string | null>>();

export async function fetchGaugeNote(b: Box, f: Fetch, waitMs = 4000): Promise<string | null> {
  const key = `${((b.north + b.south) / 2).toFixed(2)},${((b.east + b.west) / 2).toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600 * 1000) return hit.note;
  let p = inflight.get(key);
  if (!p) {
    p = read(b, f).then((note) => {
      if (note) cache.set(key, { at: Date.now(), note });
      inflight.delete(key);
      return note;
    });
    inflight.set(key, p);
  }
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), waitMs))]);
}

async function read(b: Box, f: Fetch): Promise<string | null> {
  try {
    const lat = (b.north + b.south) / 2, lng = (b.east + b.west) / 2;
    const pad = 0.3;
    const siteUrl =
      `https://waterservices.usgs.gov/nwis/site/?format=rdb&bBox=${(lng - pad).toFixed(4)},${(lat - pad).toFixed(4)},${(lng + pad).toFixed(4)},${(lat + pad).toFixed(4)}` +
      "&siteType=ST&siteStatus=active&hasDataTypeCd=dv&parameterCd=00060";
    const res = await within(f(siteUrl, { headers: { "user-agent": "esaus-trails (hunting map)" } }), 25000);
    if (!res.ok) return null;
    const site = nearestSite(parseSites(await res.text()), lat, lng);
    if (!site) return null;
    const dvUrl = `https://waterservices.usgs.gov/nwis/dv/?format=json&sites=${site.id}&parameterCd=00060&statCd=00003&period=P1825D`;
    const r2 = await within(f(dvUrl, { headers: { "user-agent": "esaus-trails (hunting map)" } }), 25000);
    if (!r2.ok) return null;
    const body = (await r2.json()) as { value?: { timeSeries?: { values?: { value?: { value: string; dateTime: string }[] }[] }[] } };
    const vals = body.value?.timeSeries?.[0]?.values?.[0]?.value ?? [];
    const days: Day[] = vals
      .map((v) => ({ date: v.dateTime.slice(0, 10), cfs: Number(v.value) }))
      .filter((d) => Number.isFinite(d.cfs) && d.cfs >= 0);
    return gaugeLine(site, miles(lat, lng, site.lat, site.lng), days);
  } catch {
    return null;
  }
}
