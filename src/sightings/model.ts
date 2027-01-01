import { moonPhase, type Moon } from '../model/atmosphere';
import type { SignNudge } from '../model/movement';
import type { PhotoPin } from '../photos/types';
import type { LngLat } from '../map/geo';
import type { Waypoint } from '../tools/types';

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
  source: 'hand' | 'trailcam' | 'mark';
  /** For kind 'sign': what the sign is. */
  sign?: SignKind;
}

export type SignKind = 'bed' | 'food' | 'rub' | 'scrape' | 'trail' | 'bumped' | 'shed' | 'kill';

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

const ICON_SIGN: Partial<Record<string, SignKind>> = { bed: 'bed', food: 'food', rub: 'rub', scrape: 'scrape', trail: 'trail' };
const TAG_SIGN: Record<string, SignKind> = { bedding: 'bed', food: 'food', trail: 'trail', rub: 'rub', scrape: 'scrape' };
const WORD_SIGN: [RegExp, SignKind][] = [
  [/\b(bump(ed)?|spook(ed)?|jumped|busted)\b/i, 'bumped'],
  [/\bsheds?\b/i, 'shed'],
  [/\b(shot|killed|harvest(ed)?|tagged|my first (deer|buck|doe))\b/i, 'kill'],
];

/**
 * Deer sign you already marked: waypoint icons (bed, food, rub, scrape, trail), photo tags, and words in notes
 * (bumped, shed, kill). Computed fresh from the marks on this phone each time; nothing is copied or uploaded.
 */
export function signFromMarks(src: { waypoints: Waypoint[]; pins: PhotoPin[]; photoTakenAt?: (photoId: string) => string | null | undefined }): Sighting[] {
  const out: Sighting[] = [];
  const add = (id: string, at: string | null, lngLat: LngLat, sign: SignKind, note: string) => {
    const t = at ? Date.parse(at) : NaN;
    const when = Number.isFinite(t) ? new Date(t) : new Date(0);
    out.push({ id: `mark-${id}-${sign}`, at: when.getTime(), hour: when.getHours(), lngLat, kind: 'sign', count: 1, note: note || undefined, windFromDeg: null, tempF: null, moon: null, source: 'mark', sign });
  };
  for (const w of src.waypoints) {
    const signs = new Set<SignKind>();
    const icon = ICON_SIGN[w.icon];
    if (icon) signs.add(icon);
    for (const [re, k] of WORD_SIGN) if (re.test(`${w.name} ${w.notes}`)) signs.add(k);
    // The sign was there when the picture was taken, which can be well before the marker was dropped.
    const taken = (w.photoIds ?? []).map((id) => src.photoTakenAt?.(id)).filter((t): t is string => !!t && Number.isFinite(Date.parse(t)));
    taken.sort();
    const when = taken[0] ?? w.createdAt;
    for (const k of signs) add(w.id, when, w.position, k, w.notes);
  }
  for (const p of src.pins) {
    const signs = new Set<SignKind>();
    for (const t of p.tags) { const k = TAG_SIGN[t.toLowerCase()]; if (k) signs.add(k); }
    for (const [re, k] of WORD_SIGN) if (re.test(`${p.name} ${p.notes}`)) signs.add(k);
    for (const k of signs) add(p.id, p.takenAt ?? p.createdAt, [p.position.lng, p.position.lat], k, p.notes);
  }
  return out;
}

const SIGN_WORD: Record<SignKind, [string, string]> = {
  bed: ['bed', 'beds'], food: ['food spot', 'food spots'], rub: ['rub', 'rubs'], scrape: ['scrape', 'scrapes'],
  trail: ['trail', 'trails'], bumped: ['place you bumped deer', 'places you bumped deer'], shed: ['shed', 'sheds'], kill: ['harvest', 'harvests'],
};

/** "Your marks show 2 rubs and 1 scrape." Empty when no sign is marked. */
export function markLines(signs: Sighting[]): string[] {
  const n = new Map<SignKind, number>();
  for (const s of signs) if (s.sign) n.set(s.sign, (n.get(s.sign) ?? 0) + 1);
  if (!n.size) return [];
  const parts = [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k, c]) => `${c} ${SIGN_WORD[k][c === 1 ? 0 : 1]}`);
  return [`Your marks show ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}.`];
}

/**
 * The marks and sightings as nudges for the movement model: bed sign, bumped deer and deer seen at midday count
 * as bedding evidence; trail, rub and scrape sign, kills and deer seen on the move count as trail evidence.
 * Food and shed marks are left out (the food model has its own inputs).
 */
export function signNudges(list: Sighting[]): SignNudge[] {
  const out: SignNudge[] = [];
  for (const x of list) {
    if (x.kind === 'sign') {
      if (x.sign === 'bed' || x.sign === 'bumped') out.push({ lngLat: x.lngLat, kind: 'bed', weight: 1 });
      else if (x.sign === 'rub' || x.sign === 'scrape' || x.sign === 'trail') out.push({ lngLat: x.lngLat, kind: 'corridor', weight: 1 });
      else if (x.sign === 'kill') out.push({ lngLat: x.lngLat, kind: 'corridor', weight: 0.5 });
    } else {
      const midday = x.hour >= 9 && x.hour <= 15;
      out.push({ lngLat: x.lngLat, kind: midday ? 'bed' : 'corridor', weight: 0.6 });
    }
  }
  return out;
}
