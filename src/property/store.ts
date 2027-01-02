import type { LngLat } from '../map/geo';

/**
 * The one piece of ground the hunter hunts. Lives in this phone's localStorage only: the spot is private,
 * so it is never uploaded and never written into the repository.
 */
export interface Property {
  center: LngLat;
  zoom: number;
  /** The edge of the farm, drawn by the hunter. Sit spots stay inside it. Absent until drawn. */
  boundary?: LngLat[];
}

const KEY = 'esau-property';

export function readProperty(): Property | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const c = v?.center;
    if (!Array.isArray(c) || c.length !== 2 || !c.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    if (typeof v.zoom !== 'number' || !Number.isFinite(v.zoom)) return null;
    const b = Array.isArray(v.boundary) && v.boundary.length >= 3 && v.boundary.every((q: unknown) => Array.isArray(q) && q.length === 2 && q.every((n) => typeof n === 'number' && Number.isFinite(n)))
      ? (v.boundary as [number, number][]).map((q) => [q[0], q[1]] as LngLat)
      : undefined;
    return { center: [c[0], c[1]], zoom: v.zoom, ...(b ? { boundary: b } : {}) };
  } catch {
    return null;
  }
}

export function saveProperty(p: Property): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: the app still works, it just forgets */
  }
}

export function clearProperty(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
