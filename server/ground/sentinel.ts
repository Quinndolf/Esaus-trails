import { fromUrl } from "geotiff";

/**
 * A recent Sentinel-2 look (free ESA imagery, 10 m, every ~5 days) at how green the visible map is right now:
 * greens still standing (conifers, winter wheat, cover crops, food plots) versus bare or cut ground. That shows
 * recent change the older NAIP picture can't: a cornfield that was cut, a new clearing, leaf-off cover.
 * Found with the Element84 STAC search; the pixels are read as a small window of a cloud-optimised GeoTIFF on
 * AWS, so nothing big is downloaded. Best-effort: any failure returns null.
 */
type Fetch = typeof fetch;
interface Box { west: number; south: number; east: number; north: number }

/** WGS84 lon/lat to UTM easting/northing (metres, northern hemisphere) for a given zone. Standard series. */
export function lonLatToUtm(lng: number, lat: number, zone: number): [number, number] {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996;
  const e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const phi = (lat * Math.PI) / 180;
  const lam = ((lng - ((zone - 1) * 6 - 180 + 3)) * Math.PI) / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
  const T = Math.tan(phi) ** 2, C = ep2 * Math.cos(phi) ** 2, A = lam * Math.cos(phi);
  const M = a * ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * phi - ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * phi) + ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * phi) - ((35 * e2 ** 3) / 3072) * Math.sin(6 * phi));
  const x = 500000 + k0 * N * (A + ((1 - T + C) * A ** 3) / 6 + ((5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5) / 120);
  const y = k0 * (M + N * Math.tan(phi) * (A ** 2 / 2 + ((5 - T + 9 * C + 4 * C ** 2) * A ** 4) / 24 + ((61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6) / 720));
  return [x, y];
}

/** Pixel window (left, top, right, bottom) covering `b` on a north-up UTM raster. */
export function pickWindow(b: Box, zone: number, origin: number[], res: number[]): { left: number; top: number; right: number; bottom: number } {
  const corners = [lonLatToUtm(b.west, b.south, zone), lonLatToUtm(b.east, b.north, zone), lonLatToUtm(b.west, b.north, zone), lonLatToUtm(b.east, b.south, zone)];
  const xs = corners.map((c) => (c[0] - origin[0]!) / res[0]!);
  const ys = corners.map((c) => (c[1] - origin[1]!) / res[1]!);
  return { left: Math.floor(Math.min(...xs)), top: Math.floor(Math.min(...ys)), right: Math.ceil(Math.max(...xs)), bottom: Math.ceil(Math.max(...ys)) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function ndviLine(ndvi: number[], day: string): string | null {
  const v = ndvi.filter((x) => Number.isFinite(x));
  if (!v.length) return null;
  const green = Math.round((100 * v.filter((x) => x >= 0.5).length) / v.length);
  const bare = Math.round((100 * v.filter((x) => x < 0.2).length) / v.length);
  const d = new Date(`${day}T12:00:00Z`);
  return `Satellite (Sentinel-2, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}): ${green}% of this map is still green (conifers, winter crops or food plots) and ${bare}% is bare or cut ground.`;
}

/** Gives up after 5 s so a slow satellite lookup never holds up the read. */
export function fetchRecentNdviNote(b: Box, f: Fetch): Promise<string | null> {
  return Promise.race([read(b, f), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
}

async function read(b: Box, f: Fetch): Promise<string | null> {
  try {
    const res = await f("https://earth-search.aws.element84.com/v1/search", {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "esaus-trails (hunting map)" },
      body: JSON.stringify({
        collections: ["sentinel-2-l2a"],
        bbox: [b.west, b.south, b.east, b.north],
        limit: 1,
        query: { "eo:cloud_cover": { lt: 25 } },
        sortby: [{ field: "properties.datetime", direction: "desc" }],
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const item = ((await res.json()) as any).features?.[0];
    if (!item) return null;
    const code: string | number | undefined = item.properties?.["proj:code"] ?? item.properties?.["proj:epsg"];
    const zone = Number(String(code).replace(/^EPSG:/, "")) - 32600;
    if (!(zone >= 1 && zone <= 60)) return null; // northern-hemisphere UTM only
    const [red, nir] = await Promise.all([fromUrl(item.assets.red.href), fromUrl(item.assets.nir.href)]);
    const [ri, ni] = await Promise.all([red.getImage(), nir.getImage()]);
    const win = pickWindow(b, zone, ri.getOrigin(), ri.getResolution());
    const opts = { window: [win.left, win.top, win.right, win.bottom] as [number, number, number, number], width: 32, height: 32, interleave: false, signal: AbortSignal.timeout(8000) };
    const [R, N] = await Promise.all([ri.readRasters(opts), ni.readRasters(opts)]);
    const r = (R as any)[0] as ArrayLike<number>, n = (N as any)[0] as ArrayLike<number>;
    const ndvi: number[] = [];
    for (let i = 0; i < r.length; i++) {
      const sum = n[i]! + r[i]!;
      ndvi.push(sum > 0 ? (n[i]! - r[i]!) / sum : NaN);
    }
    return ndviLine(ndvi, String(item.properties.datetime).slice(0, 10));
  } catch {
    return null;
  }
}
