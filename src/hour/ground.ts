import type { GroundGrid } from '../esau/types';

export interface Bbox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** Same footprint the prototype's "Analyze this view" used: about 1.6 x 1.5 miles around the center. */
export function bboxAround([lng, lat]: [number, number]): Bbox {
  return { west: lng - 0.03, east: lng + 0.03, south: lat - 0.022, north: lat + 0.022 };
}

const MI_PER_DEG_LAT = 69;
/** Esau reads what you're looking at, but never less than ~200 acres or more than a few square miles: what a hunter can walk in a couple of hours. */
export const MIN_SIDE_MI = 0.6;
export const MAX_SIDE_MI = 2;

/** The box around a drawn farm boundary, with a little room, or null when there isn't one. */
export function boundaryBox(ring: [number, number][] | null | undefined): Bbox | null {
  if (!ring || ring.length < 3) return null;
  const lngs = ring.map((p) => p[0]), lats = ring.map((p) => p[1]);
  const west = Math.min(...lngs), east = Math.max(...lngs), south = Math.min(...lats), north = Math.max(...lats);
  const padLng = (east - west) * 0.08, padLat = (north - south) * 0.08;
  return { west: west - padLng, east: east + padLng, south: south - padLat, north: north + padLat };
}

/** How far from the farm you can be, still looking at it, before the read goes back to following the screen. */
const NEAR_FARM_MI = 0.5;

/**
 * The ground to read for a map view: the visible box, clamped to walkable size around its center.
 * With a farm boundary drawn and the screen on or near the farm, read the whole farm instead (same size limits),
 * so the thermals, wind and trails cover all of it however the map is panned or zoomed.
 */
export function viewBbox(view: Bbox, boundary?: [number, number][] | null): Bbox {
  const farm = boundaryBox(boundary);
  if (farm) {
    const vlat = (view.south + view.north) / 2, vlng = (view.west + view.east) / 2;
    const flat = (farm.south + farm.north) / 2;
    const nearLat = NEAR_FARM_MI / MI_PER_DEG_LAT, nearLng = NEAR_FARM_MI / (MI_PER_DEG_LAT * Math.cos((flat * Math.PI) / 180));
    const near = vlng > farm.west - nearLng && vlng < farm.east + nearLng && vlat > farm.south - nearLat && vlat < farm.north + nearLat;
    if (near) return clampBox(farm);
  }
  return clampBox(view);
}

function clampBox(view: Bbox): Bbox {
  const lat = (view.south + view.north) / 2;
  const lng = (view.west + view.east) / 2;
  const miPerLng = MI_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
  const clamp = (v: number) => Math.min(MAX_SIDE_MI, Math.max(MIN_SIDE_MI, v));
  const halfLat = clamp((view.north - view.south) * MI_PER_DEG_LAT) / MI_PER_DEG_LAT / 2;
  const halfLng = clamp((view.east - view.west) * miPerLng) / miPerLng / 2;
  return { west: lng - halfLng, east: lng + halfLng, south: lat - halfLat, north: lat + halfLat };
}

/** How far a hunter on foot works from the middle of the screen: the hunt area is at most this wide and tall. */
export const REACH_MI = 1;

/**
 * The part of the screen a hunter can actually walk and hunt: the screen itself, or when zoomed out wider than
 * REACH_MI, a REACH_MI box at its middle. Trails, beds, sit spots and Esau's talk all stay inside it.
 */
export function huntBox(view: Bbox): Bbox {
  const lat = (view.south + view.north) / 2;
  const lng = (view.west + view.east) / 2;
  const halfLat = REACH_MI / MI_PER_DEG_LAT / 2;
  const halfLng = REACH_MI / (MI_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180)) / 2;
  return {
    west: Math.max(view.west, lng - halfLng),
    east: Math.min(view.east, lng + halfLng),
    south: Math.max(view.south, lat - halfLat),
    north: Math.min(view.north, lat + halfLat),
  };
}

/** Is a loaded grid still the right read for this view? Same ground (center inside it) and about the same scale. */
export function groundFits(grid: Bbox, want: Bbox): boolean {
  const cx = (want.west + want.east) / 2;
  const cy = (want.south + want.north) / 2;
  const inside = cx > grid.west && cx < grid.east && cy > grid.south && cy < grid.north;
  const ratio = (want.north - want.south) / (grid.north - grid.south);
  return inside && ratio > 0.7 && ratio < 1.4;
}

/** The server gives up at 30 s; wait a little longer for its answer, then stop so the screen never sits on "loading". */
export const GROUND_TIMEOUT_MS = 40_000;

/** Ground grid (elevation, cover, crop, weather) from the server's /api/ground. Stops after GROUND_TIMEOUT_MS, body included. */
export async function fetchGround(b: Bbox, opts: { signal?: AbortSignal; cells?: number } = {}): Promise<GroundGrid> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), GROUND_TIMEOUT_MS);
  // One controller for both reasons to stop. (AbortSignal.any is missing on iPhones before iOS 17.4.)
  const stop = new AbortController();
  const onTimeout = () => stop.abort();
  const onCaller = () => stop.abort();
  timeout.signal.addEventListener('abort', onTimeout);
  if (opts.signal?.aborted) stop.abort();
  opts.signal?.addEventListener('abort', onCaller);
  try {
    return await readGround(b, stop.signal, opts.cells);
  } catch (err) {
    if (timeout.signal.aborted && !opts.signal?.aborted) throw new Error('Reading the ground took too long. Check your signal and try again.');
    throw err;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onCaller);
  }
}

async function readGround(b: Bbox, signal: AbortSignal, cellsOpt?: number): Promise<GroundGrid> {
  const cells = String(cellsOpt ?? 32);
  const q = new URLSearchParams({
    west: b.west.toFixed(5),
    south: b.south.toFixed(5),
    east: b.east.toFixed(5),
    north: b.north.toFixed(5),
    cols: cells,
    rows: cells,
  });
  const res = await fetch(`/api/ground?${q}`, { signal });
  if (!res.ok) {
    let detail = '';
    try {
      detail = ((await res.json()) as { error?: string }).error ?? '';
    } catch {
      /* not json */
    }
    throw new Error(detail || `Couldn't read this ground (${res.status})`);
  }
  const grid = (await res.json()) as GroundGrid;
  if (!grid.elevationM?.length || grid.elevationM.length !== grid.cols * grid.rows)
    throw new Error('Ground came back incomplete');
  if (!grid.weather?.hours?.length) throw new Error('No weather for this ground');
  return grid;
}
