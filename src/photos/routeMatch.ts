import type { TrackPoint } from '../tools/types';
import { GAP_MS } from '../tools/hunt';

export interface RouteSpot {
  lng: number;
  lat: number;
  /** Seconds between the picture and the nearest recorded point. */
  offBySeconds: number;
}

/**
 * Where the hunter was when a picture was taken, from a recorded hunt route. Only used for pictures that carry no
 * location of their own. Never guesses across a recording gap: the picture's time must fall between two points
 * the phone recorded in one go, or within a short moment of the route's first or last point.
 */
export function spotFromRoute(takenAtMs: number, routes: TrackPoint[][]): RouteSpot | null {
  if (!Number.isFinite(takenAtMs)) return null;
  let best: RouteSpot | null = null;
  for (const pts of routes) {
    const p = pts.filter((x) => x.lngLat.every(Number.isFinite) && Number.isFinite(x.time)).sort((a, b) => a.time - b.time);
    for (let i = 0; i < p.length; i++) {
      const a = p[i]!;
      const b = p[i + 1];
      let spot: RouteSpot | null = null;
      if (b && takenAtMs >= a.time && takenAtMs <= b.time && !b.gap) {
        const f = b.time === a.time ? 0 : (takenAtMs - a.time) / (b.time - a.time);
        spot = {
          lng: a.lngLat[0] + (b.lngLat[0] - a.lngLat[0]) * f,
          lat: a.lngLat[1] + (b.lngLat[1] - a.lngLat[1]) * f,
          offBySeconds: Math.round(Math.min(takenAtMs - a.time, b.time - takenAtMs) / 1000),
        };
      } else if (Math.abs(takenAtMs - a.time) <= GAP_MS && (!b || b.gap || takenAtMs > b.time || takenAtMs < a.time)) {
        // Just past the end of a recorded piece (or just before its start).
        const end = !b || b.gap;
        const start = i === 0 || a.gap;
        if ((end && takenAtMs >= a.time) || (start && takenAtMs <= a.time)) {
          spot = { lng: a.lngLat[0], lat: a.lngLat[1], offBySeconds: Math.round(Math.abs(takenAtMs - a.time) / 1000) };
        }
      }
      if (spot && (!best || spot.offBySeconds < best.offBySeconds)) best = spot;
    }
  }
  return best;
}
