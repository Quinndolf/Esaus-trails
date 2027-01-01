import { moonPhase, type Moon } from '../model/atmosphere';

/**
 * A deer (or sign) the hunter saw, logged by hand or copied from a trail cam clip. It lives only in this
 * phone's localStorage; nothing here is uploaded and Esau's server never sees it.
 */
export type SightingKind = 'deer' | 'buck' | 'doe' | 'fawn' | 'sign';

export interface Sighting {
  id: string;
  /** When it was seen (ms since epoch). */
  at: number;
  /** Hour of day, 0-23, on the phone's clock. */
  hour: number;
  lngLat: [number, number];
  kind: SightingKind;
  /** How many animals. */
  count: number;
  note?: string;
  /** Degrees the wind blew from, if known. */
  windFromDeg: number | null;
  tempF: number | null;
  moon: Moon | null;
  source: 'hand' | 'trailcam';
}

export const MIN_FOR_INSIGHT = 5;
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const windWord = (deg: number) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]!;

export interface NewSighting {
  at: Date;
  lngLat: [number, number];
  kind: SightingKind;
  count?: number;
  note?: string;
  weather?: { windFromDeg?: number | null; tempF?: number | null };
  source?: Sighting['source'];
}

export function makeSighting(n: NewSighting): Sighting {
  return {
    id: `${n.at.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    at: n.at.getTime(),
    hour: n.at.getHours(),
    lngLat: n.lngLat,
    kind: n.kind,
    count: Math.max(1, Math.round(n.count ?? 1)),
    note: n.note,
    windFromDeg: n.weather?.windFromDeg ?? null,
    tempF: n.weather?.tempF ?? null,
    moon: moonPhase(n.at),
    source: n.source ?? 'hand',
  };
}

export interface Insight {
  enough: boolean;
  entries: number;
  deerSeen: number;
  /** Deer seen per hour of day. */
  byHour: number[];
  /** Busiest hours, most first (up to 3). */
  topHours: number[];
  /** Compass word for the wind you most often saw deer in. */
  topWind: string | null;
  /** Places (about 90 yd across) with the most entries. */
  hotSpots: { lngLat: [number, number]; count: number }[];
  lines: string[];
}

const CELL_DEG = 0.001; // about 90-110 yd

const hourWord = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'am' : 'pm'}`;

/** What your own log says. Plain counts, no modelling; Esau's read stays the model's until the log is big. */
export function sightingInsight(list: Sighting[]): Insight {
  const deer = list.filter((x) => x.kind !== 'sign');
  const byHour = Array<number>(24).fill(0);
  const wind = new Map<string, number>();
  const cells = new Map<string, { sum: [number, number]; count: number }>();
  let deerSeen = 0;
  for (const x of deer) {
    byHour[x.hour] = (byHour[x.hour] ?? 0) + x.count;
    deerSeen += x.count;
    if (x.windFromDeg != null) wind.set(windWord(x.windFromDeg), (wind.get(windWord(x.windFromDeg)) ?? 0) + 1);
    const key = `${Math.round(x.lngLat[0] / CELL_DEG)},${Math.round(x.lngLat[1] / CELL_DEG)}`;
    const c = cells.get(key) ?? { sum: [0, 0], count: 0 };
    c.sum = [c.sum[0] + x.lngLat[0], c.sum[1] + x.lngLat[1]];
    c.count++;
    cells.set(key, c);
  }
  const topHours = byHour.map((n, h) => ({ n, h })).filter((e) => e.n > 0).sort((a, b) => b.n - a.n || a.h - b.h).slice(0, 3).map((e) => e.h);
  const topWind = [...wind.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const hotSpots = [...cells.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((c) => ({ lngLat: [c.sum[0] / c.count, c.sum[1] / c.count] as [number, number], count: c.count }));
  const enough = deer.length >= MIN_FOR_INSIGHT;
  const lines = enough
    ? [
        `You've logged ${deerSeen} deer in ${deer.length} sightings.`,
        `Busiest: ${topHours.map(hourWord).join(', ')}.`,
        ...(topWind ? [`Most were seen with a ${topWind} wind.`] : []),
        ...(hotSpots[0] && hotSpots[0].count >= 2 ? [`${hotSpots[0].count} sightings came from one spot about 100 yards across.`] : []),
      ]
    : [`Keep logging: ${MIN_FOR_INSIGHT - deer.length} more sighting${MIN_FOR_INSIGHT - deer.length === 1 ? '' : 's'} and I can start reading your pattern.`];
  return { enough, entries: list.length, deerSeen, byHour, topHours, topWind, hotSpots, lines };
}
