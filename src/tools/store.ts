import { create } from 'zustand';
import { distance, type LngLat } from '../map/geo';
import { GAP_MS, clearActiveHunt, loadActiveHunt, saveActiveHunt, segmentsOf, type ActiveHunt } from './hunt';
import { deletePhoto, savePhoto } from '../photos/photoDb';
import { makeThumbnail } from '../photos/thumbnail';
import * as db from './db';
import type { Shape, ShapeKind, ToolMode, Track, TrackPoint, Waypoint, WaypointIcon } from './types';

/** GPS fixes worse than this are too jumpy to add to a recorded route. */
const TRACK_MAX_ACCURACY_M = 35;
/** Ignore jitter while standing still. */
const TRACK_MIN_STEP_M = 4;

export type WaypointPatch = Partial<Pick<Waypoint, 'name' | 'icon' | 'notes' | 'position'>>;

type Recording = ActiveHunt;

interface ToolsState {
  loaded: boolean;
  waypoints: Waypoint[];
  shapes: Shape[];
  tracks: Track[];

  mode: ToolMode;
  /** Points tapped so far while measuring or drawing. */
  draft: LngLat[];
  selectedWaypointId: string | null;
  recording: Recording | null;

  load(): Promise<void>;

  addWaypoint(input: { position: LngLat; altitude?: number | null; accuracyM?: number | null; icon?: WaypointIcon; name?: string }): Promise<Waypoint>;
  updateWaypoint(id: string, patch: WaypointPatch): Promise<void>;
  addWaypointPhoto(id: string, file: File): Promise<void>;
  removeWaypointPhoto(id: string, photoId: string): Promise<void>;
  removeWaypoint(id: string): Promise<void>;
  selectWaypoint(id: string | null): void;

  setMode(mode: ToolMode): void;
  tapMap(at: LngLat): Promise<void>;
  undoPoint(): void;
  clearDraft(): void;
  saveDraft(name?: string): Promise<Shape | null>;
  removeShape(id: string): Promise<void>;
  renameShape(id: string, name: string): Promise<void>;

  startTrack(): void;
  addFix(fix: { lngLat: LngLat; accuracy: number; altitude: number | null; time: number }): void;
  stopTrack(): Promise<Track | null>;
  removeTrack(id: string): Promise<void>;
  renameTrack(id: string, name: string): Promise<void>;
}

/** Standing-still fixes only refresh the 'still recording' time: save those at most every 5 s. */
let lastSave = 0;
function persistSoon(get: () => { recording: Recording | null }) {
  const t = Date.now();
  if (t - lastSave < 5000) return;
  lastSave = t;
  const rec = get().recording;
  if (rec) saveActiveHunt(rec);
}

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID();
const byNewest = <T extends { createdAt: string }>(a: T, b: T) => b.createdAt.localeCompare(a.createdAt);

export const useTools = create<ToolsState>((set, get) => ({
  loaded: false,
  waypoints: [],
  shapes: [],
  tracks: [],
  mode: 'none',
  draft: [],
  selectedWaypointId: null,
  recording: null,

  async load() {
    const [waypoints, shapes, tracks] = await Promise.all([db.all('waypoints'), db.all('shapes'), db.all('tracks')]);
    set({
      loaded: true,
      waypoints: waypoints.sort(byNewest),
      shapes: shapes.sort(byNewest),
      tracks: tracks.sort((a, b) => b.startedAt - a.startedAt),
      // A hunt that was running when the app closed picks up where it left off.
      recording: get().recording ?? loadActiveHunt(),
    });
  },

  async addWaypoint({ position, altitude = null, accuracyM = null, icon = 'x', name }) {
    const stamp = now();
    const wp: Waypoint = {
      id: newId(),
      name: name ?? `Waypoint ${get().waypoints.length + 1}`,
      icon,
      notes: '',
      position,
      altitude,
      accuracyM,
      photoIds: [],
      createdAt: stamp,
      updatedAt: stamp,
    };
    await db.put('waypoints', wp);
    set({ waypoints: [wp, ...get().waypoints], selectedWaypointId: wp.id });
    return wp;
  },

  async updateWaypoint(id, patch) {
    const current = get().waypoints.find((w) => w.id === id);
    if (!current) return;
    const next: Waypoint = { ...current, ...patch, updatedAt: now() };
    await db.put('waypoints', next);
    set({ waypoints: get().waypoints.map((w) => (w.id === id ? next : w)) });
  },

  async addWaypointPhoto(id, file) {
    const current = get().waypoints.find((w) => w.id === id);
    if (!current) return;
    const photoId = newId();
    // Phones hand back a File that points at a temporary file in the camera roll. Copy the bytes now so the
    // stored photo is a real blob that is still there after the picker closes and the app reloads.
    const type = file.type || 'image/jpeg';
    const blob = new Blob([await readBytes(file)], { type });
    await savePhoto({
      id: photoId,
      blob,
      thumb: await makeThumbnail(blob),
      mimeType: type,
      fileName: file.name || 'photo.jpg',
      createdAt: now(),
    });
    const latest = get().waypoints.find((w) => w.id === id) ?? current;
    const next = { ...latest, photoIds: [...latest.photoIds, photoId], updatedAt: now() };
    await db.put('waypoints', next);
    set({ waypoints: get().waypoints.map((w) => (w.id === id ? next : w)) });
  },

  async removeWaypointPhoto(id, photoId) {
    const current = get().waypoints.find((w) => w.id === id);
    if (!current) return;
    const next = { ...current, photoIds: current.photoIds.filter((p) => p !== photoId), updatedAt: now() };
    await db.put('waypoints', next);
    await deletePhoto(photoId);
    set({ waypoints: get().waypoints.map((w) => (w.id === id ? next : w)) });
  },

  async removeWaypoint(id) {
    const wp = get().waypoints.find((w) => w.id === id);
    if (!wp) return;
    await db.remove('waypoints', id);
    await Promise.all(wp.photoIds.map(deletePhoto));
    set({
      waypoints: get().waypoints.filter((w) => w.id !== id),
      selectedWaypointId: get().selectedWaypointId === id ? null : get().selectedWaypointId,
    });
  },

  selectWaypoint(id) {
    set({ selectedWaypointId: id });
  },

  setMode(mode) {
    set({ mode, draft: [] });
  },

  async tapMap(at) {
    const { mode } = get();
    if (mode === 'drop-waypoint') {
      set({ mode: 'none' });
      await get().addWaypoint({ position: at, icon: 'flag' });
      return;
    }
    if (mode === 'measure' || mode === 'draw-line' || mode === 'draw-area') set({ draft: [...get().draft, at] });
  },

  undoPoint() {
    set({ draft: get().draft.slice(0, -1) });
  },

  clearDraft() {
    set({ draft: [] });
  },

  async saveDraft(name) {
    const { mode, draft, shapes } = get();
    const kind: ShapeKind | null = mode === 'draw-area' ? 'area' : mode === 'draw-line' || mode === 'measure' ? 'line' : null;
    if (!kind || draft.length < (kind === 'area' ? 3 : 2)) return null;
    const shape: Shape = {
      id: newId(),
      name: name?.trim() || `${kind === 'area' ? 'Area' : 'Line'} ${shapes.filter((s) => s.kind === kind).length + 1}`,
      kind,
      points: draft,
      notes: '',
      createdAt: now(),
    };
    await db.put('shapes', shape);
    set({ shapes: [shape, ...shapes], draft: [], mode: 'none' });
    return shape;
  },

  async removeShape(id) {
    await db.remove('shapes', id);
    set({ shapes: get().shapes.filter((s) => s.id !== id) });
  },

  async renameShape(id, name) {
    const s = get().shapes.find((x) => x.id === id);
    if (!s || !name.trim()) return;
    const next = { ...s, name: name.trim() };
    await db.put('shapes', next);
    set({ shapes: get().shapes.map((x) => (x.id === id ? next : x)) });
  },

  startTrack() {
    if (get().recording) return;
    const rec: Recording = { startedAt: Date.now(), points: [], distance: 0, lastFixAt: null };
    set({ recording: rec });
    saveActiveHunt(rec);
  },

  addFix({ lngLat, accuracy, altitude, time }) {
    const rec = get().recording;
    if (!rec || accuracy > TRACK_MAX_ACCURACY_M) return;
    const last = rec.points[rec.points.length - 1];
    // Silence longer than GAP_MS means nothing was recorded. Start a new piece; never draw or count the jump.
    const since = rec.lastFixAt ?? (last ? last.time : null);
    const gap = !!last && since != null && time - since > GAP_MS;
    const step = last && !gap ? distance(last.lngLat, lngLat) : 0;
    if (last && !gap && step < TRACK_MIN_STEP_M) {
      // Standing still: no new point, but the phone is clearly still recording.
      set({ recording: { ...rec, lastFixAt: time } });
      persistSoon(get);
      return;
    }
    const point: TrackPoint = gap ? { lngLat, time, altitude, gap: true } : { lngLat, time, altitude };
    const next = { ...rec, points: [...rec.points, point], distance: rec.distance + step, lastFixAt: time };
    set({ recording: next });
    saveActiveHunt(next); // a new point is a step the hunter took: always keep it
  },

  async stopTrack() {
    const rec = get().recording;
    set({ recording: null });
    clearActiveHunt();
    if (!rec || rec.points.length < 2) return null;
    const started = new Date(rec.startedAt);
    const track: Track = {
      id: newId(),
      name: `Hunt ${started.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${started.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`,
      points: rec.points,
      startedAt: rec.startedAt,
      endedAt: Date.now(),
      distance: rec.distance,
      gapCount: Math.max(0, segmentsOf(rec.points).length - 1),
    };
    await db.put('tracks', track);
    set({ tracks: [track, ...get().tracks] });
    return track;
  },

  async removeTrack(id) {
    await db.remove('tracks', id);
    set({ tracks: get().tracks.filter((t) => t.id !== id) });
  },

  async renameTrack(id, name) {
    const t = get().tracks.find((x) => x.id === id);
    if (!t || !name.trim()) return;
    const next = { ...t, name: name.trim() };
    await db.put('tracks', next);
    set({ tracks: get().tracks.map((x) => (x.id === id ? next : x)) });
  },
}));

/** True while a tool owns map taps, so tap-to-read (Esau) should stay quiet. */
export function isToolCapturingTaps(): boolean {
  return useTools.getState().mode !== 'none';
}

/** File bytes, with a FileReader fallback for older phone browsers that lack Blob.arrayBuffer(). */
function readBytes(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}

// Phones freeze or close a hidden page without warning: write the running hunt down the moment it is hidden.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const rec = useTools.getState().recording;
    if (document.visibilityState === 'hidden' && rec) saveActiveHunt(rec);
  });
}
