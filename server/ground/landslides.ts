/**
 * Mapped landslides near the land, from the Kentucky Geological Survey's free landslide inventory: known slides
 * (points, with the year they failed when it is known) plus slides found on LiDAR. Slides close trails and
 * roads and mark slopes that are unstable after heavy rain. Absence of a mapped slide is not proof of stable
 * ground. Best-effort: any failure returns null.
 */
type Fetch = typeof fetch;
interface Box { west: number; south: number; east: number; north: number }
export interface LandslideCounts { points: number; lidar: number; years: number[] }

export function landslideLine(c: LandslideCounts): string | null {
  const total = c.points + c.lidar;
  if (total <= 0) return null;
  const year = c.years.length ? Math.max(...c.years) : null;
  return (
    `Landslides (Kentucky Geological Survey, within about 1.5 miles): ${total} mapped${year ? `, the latest known failure in ${year}` : ""}. ` +
    "Steep slopes near them can slide again after heavy rain, so deer and trails avoid them."
  );
}

const BASE = "https://kgs.uky.edu/arcgis/rest/services/Hazards/LandslideInformationMap/MapServer";

export async function fetchLandslideNote(b: Box, f: Fetch): Promise<string | null> {
  try {
    const pad = 0.022; // about 1.5 miles
    const geom = `${(b.west - pad).toFixed(5)},${(b.south - pad).toFixed(5)},${(b.east + pad).toFixed(5)},${(b.north + pad).toFixed(5)}`;
    const q = (layer: number, extra: string) =>
      `${BASE}/${layer}/query?where=1%3D1&geometry=${geom}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&${extra}&f=json`;
    const get = async (url: string) => {
      const res = await Promise.race([f(url, { headers: { "user-agent": "esaus-trails (hunting map)" } }), new Promise<never>((_, r) => setTimeout(() => r(new Error("slow")), 5000))]);
      if (!res.ok) throw new Error(`kgs ${res.status}`);
      return res.json() as Promise<any>;
    };
    const [pts, lidar, recs] = await Promise.all([
      get(q(0, "returnCountOnly=true")),
      get(q(2, "returnCountOnly=true")),
      get(q(0, "outFields=FailureYear&returnGeometry=false&resultRecordCount=200")),
    ]);
    const years = ((recs.features ?? []) as { attributes?: { FailureYear?: number | null } }[])
      .map((x) => x.attributes?.FailureYear)
      .filter((y): y is number => typeof y === "number" && y > 1900 && y < 2100);
    return landslideLine({ points: Number(pts.count) || 0, lidar: Number(lidar.count) || 0, years });
  } catch {
    return null;
  }
}
