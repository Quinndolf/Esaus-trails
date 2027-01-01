import type { LngLat } from '../map/geo';
import type { TrackPoint } from './types';

/** localStorage key for the hunt that is running right now, so it survives the app closing or the phone restarting. */
export const ACTIVE_HUNT_KEY = 'esau-active-hunt';

/** No good GPS fix for this long means the phone was not recording. The next fix starts a new piece of the route. */
export const GAP_MS = 90_000;

export interface ActiveHunt {
  startedAt: number;
  points: TrackPoint[];
  distance: number;
  /** Time of the last good fix, so standing still is not mistaken for a gap. */
  lastFixAt: number | null;
}

/** The route as separate pieces, split wherever the phone stopped recording. Never joins across a gap. */
export function segmentsOf(points: TrackPoint[]): LngLat[][] {
  const out: LngLat[][] = [];
  for (const p of points) {
    if (!p.lngLat.every(Number.isFinite)) continue;
    if (p.gap || out.length === 0) out.push([p.lngLat]);
    else out[out.length - 1].push(p.lngLat);
  }
  return out;
}

export function saveActiveHunt(h: ActiveHunt): void {
  try {
    localStorage.setItem(ACTIVE_HUNT_KEY, JSON.stringify(h));
  } catch {
    /* storage full or blocked: the hunt keeps running in memory */
  }
}

export function clearActiveHunt(): void {
  try {
    localStorage.removeItem(ACTIVE_HUNT_KEY);
  } catch {
    /* ignore */
  }
}

export function loadActiveHunt(): ActiveHunt | null {
  try {
    const raw = localStorage.getItem(ACTIVE_HUNT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ActiveHunt>;
    if (!v || typeof v.startedAt !== 'number' || !Array.isArray(v.points)) return null;
    const points = v.points.filter((p) => p && Array.isArray(p.lngLat) && p.lngLat.every(Number.isFinite) && typeof p.time === 'number');
    return {
      startedAt: v.startedAt,
      points,
      distance: typeof v.distance === 'number' && Number.isFinite(v.distance) ? v.distance : 0,
      lastFixAt: typeof v.lastFixAt === 'number' ? v.lastFixAt : (points.at(-1)?.time ?? null),
    };
  } catch {
    return null;
  }
}
