import { create } from 'zustand';
import type { GroundGrid } from '../esau/types';
import { useEsau } from '../esau/ui/store';
import type { ConditionsModel } from '../model/conditions';
import { conditionsForGrid } from '../model/esau';
import { createMovementModel, type MovementModel } from '../model/movement';
import { usePhotoPins } from '../photos/store';
import { cachedTakenAt, warmTakenAt } from '../photos/takenAtCache';
import { signFromMarks, signNudges } from '../sightings/model';
import { useSightings } from '../sightings/store';
import { useTools } from '../tools/store';
import { fetchGround, type Bbox } from './ground';
import { nearestSavedGround, saveGround } from './groundCache';

/** The hunter's own sightings and marks, as nudges for the deer model. Read on this phone only. */
function currentNudges() {
  try {
    const marks = signFromMarks({ waypoints: useTools.getState().waypoints, pins: usePhotoPins.getState().pins, photoTakenAt: cachedTakenAt });
    return signNudges([...useSightings.getState().sightings, ...marks]);
  } catch {
    return [];
  }
}

const THERMALS_KEY = 'esau-show-thermals';
function readThermalsPref(): boolean {
  try {
    return localStorage.getItem(THERMALS_KEY) !== '0';
  } catch {
    return true;
  }
}

export type HourStatus = 'idle' | 'loading' | 'ready' | 'error';

interface HourState {
  status: HourStatus;
  error: string | null;
  grid: GroundGrid | null;
  conditions: ConditionsModel | null;
  movement: MovementModel | null;
  hours: Date[];
  /** The hour the slider points at. Esau's panel follows this. */
  date: Date;
  open: boolean;
  /** When the weather on screen was read, if it is a saved copy because there was no service. */
  staleSince: number | null;
  /** Show the predicted food layer (deer only). */
  showFood: boolean;
  setShowFood(on: boolean): void;
  /** Thermal shading and arrows. Off shows the bare topo underneath. Remembered on the phone. */
  showThermals: boolean;
  setShowThermals(on: boolean): void;
  setDate(d: Date): void;
  setOpen(open: boolean): void;
  load(b: Bbox): Promise<void>;
  /** For tests and offline: take a grid that's already in hand. */
  useGrid(grid: GroundGrid, now?: Date): void;
}

let inflight: AbortController | null = null;

function floorHour(d: Date) {
  return new Date(Math.floor(d.getTime() / 3600e3) * 3600e3);
}

export const useHour = create<HourState>((set, get) => ({
  status: 'idle',
  error: null,
  grid: null,
  conditions: null,
  movement: null,
  hours: [],
  date: floorHour(new Date()),
  open: false,
  staleSince: null,
  showFood: true,
  setShowFood: (showFood) => set({ showFood }),
  showThermals: readThermalsPref(),
  setShowThermals: (showThermals) => {
    set({ showThermals });
    try {
      localStorage.setItem(THERMALS_KEY, showThermals ? '1' : '0');
    } catch {
      /* ignore */
    }
  },
  setDate: (date) => {
    set({ date });
    // One clock for the whole app: Esau's tap panel reads the same hour.
    useEsau.getState().setTime(date);
  },
  setOpen: (open) => set({ open }),
  useGrid(grid, now = new Date()) {
    // Esau's tap reading and the slider share one conditions model per grid.
    const conditions = conditionsForGrid(grid);
    const movement = createMovementModel(grid, [], currentNudges());
    const hours = conditions.hours(24, now);
    set({ status: 'ready', error: null, grid, conditions, movement, hours, date: hours[0], open: true, staleSince: null });
  },
  async load(b) {
    inflight?.abort();
    const ac = new AbortController();
    inflight = ac;
    set({ status: 'loading', error: null, open: true });
    try {
      const grid = await fetchGround(b, { signal: ac.signal });
      if (ac.signal.aborted) return;
      get().useGrid(grid);
      saveGround(grid);
    } catch (err) {
      if (ac.signal.aborted) return;
      // No service: fall back to the last ground read near here, and say how old it is.
      const saved = nearestSavedGround([(b.west + b.east) / 2, (b.south + b.north) / 2]);
      if (saved) {
        get().useGrid(saved.grid);
        set({ staleSince: saved.savedAt });
        return;
      }
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    }
  },
}));

// When sightings or marks change, rebuild the deer model so the next read uses them.
const refreshMovement = () => {
  const { grid } = useHour.getState();
  if (grid) useHour.setState({ movement: createMovementModel(grid, [], currentNudges()) });
};
useSightings.subscribe((s, p) => { if (s.sightings !== p.sightings) refreshMovement(); });
// Picture times are read in the background; once known, a marker's sign is dated by its picture.
const warmPictureTimes = () => {
  const ids = useTools.getState().waypoints.flatMap((w) => w.photoIds ?? []);
  void warmTakenAt(ids).then((learned) => { if (learned) refreshMovement(); });
};
useTools.subscribe((s, p) => { if (s.waypoints !== p.waypoints) { refreshMovement(); warmPictureTimes(); } });
warmPictureTimes();
usePhotoPins.subscribe((s, p) => { if (s.pins !== p.pins) refreshMovement(); });
