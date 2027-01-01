import { create } from 'zustand';
import type { Sighting } from './model';

/** This phone only. Nothing here is ever uploaded. */
const KEY = 'esau-sightings';

const valid = (e: unknown): e is Sighting => {
  const s = e as Sighting;
  return !!s && typeof s.id === 'string' && Number.isFinite(s.at) && Number.isFinite(s.hour) && Array.isArray(s.lngLat) && s.lngLat.length === 2 && Number.isFinite(s.count);
};
const read = (): Sighting[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter(valid) : [];
  } catch {
    return [];
  }
};
const write = (list: Sighting[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
};

interface SightingState {
  sightings: Sighting[];
  add(s: Sighting): void;
  remove(id: string): void;
}

export const useSightings = create<SightingState>((set, get) => ({
  sightings: read(),
  add: (s) => {
    const sightings = [s, ...get().sightings];
    write(sightings);
    set({ sightings });
  },
  remove: (id) => {
    const sightings = get().sightings.filter((x) => x.id !== id);
    write(sightings);
    set({ sightings });
  },
}));
