import { describe, expect, it } from 'vitest';
import { makeSighting, sightingInsight, MIN_FOR_INSIGHT, type Sighting } from '../model';

const base = { lngLat: [-85.5, 37.5] as [number, number], kind: 'deer' as const, count: 1 };
const at = (iso: string) => new Date(iso);

function s(over: Partial<Sighting> & { hour: number }): Sighting {
  return { id: Math.random().toString(36), at: 0, lngLat: [-85.5, 37.5], kind: 'deer', count: 1, windFromDeg: null, tempF: null, moon: null, source: 'hand', ...over };
}

describe('makeSighting', () => {
  it('stamps the local hour, the wind, the temperature and the moon', () => {
    const when = at('2026-11-12T12:30:00Z');
    const x = makeSighting({ ...base, at: when, kind: 'buck', weather: { windFromDeg: 290, tempF: 38 } });
    expect(x.hour).toBe(when.getHours());
    expect(x.windFromDeg).toBe(290);
    expect(x.tempF).toBe(38);
    expect(x.moon?.name).toBeTruthy();
    expect(x.source).toBe('hand');
  });
  it('keeps the count at 1 or more', () => {
    expect(makeSighting({ ...base, at: new Date(), count: 0 }).count).toBe(1);
  });
});

describe('sightingInsight', () => {
  it('says to keep logging until there is enough to read', () => {
    const r = sightingInsight([s({ hour: 7 })]);
    expect(r.enough).toBe(false);
    expect(r.lines[0]).toMatch(/keep logging/i);
  });
  it('finds the busiest hours, the usual wind and the hot spot', () => {
    const list: Sighting[] = [];
    for (let i = 0; i < MIN_FOR_INSIGHT; i++) list.push(s({ hour: 7, windFromDeg: 280 }));
    list.push(s({ hour: 17, windFromDeg: 90, lngLat: [-85.49, 37.51] }));
    const r = sightingInsight(list);
    expect(r.enough).toBe(true);
    expect(r.topHours[0]).toBe(7);
    expect(r.topWind).toBe('west');
    expect(r.hotSpots[0]!.count).toBe(MIN_FOR_INSIGHT);
    expect(r.lines.join(' ')).toMatch(/7/);
  });
  it('counts deer seen, not just entries', () => {
    const list = Array.from({ length: MIN_FOR_INSIGHT }, () => s({ hour: 6, count: 3 }));
    expect(sightingInsight(list).deerSeen).toBe(MIN_FOR_INSIGHT * 3);
  });
});

import { signFromMarks, markLines } from '../model';
import type { Waypoint } from '../../tools/types';
import type { PhotoPin } from '../../photos/types';

const wp = (over: Partial<Waypoint>): Waypoint => ({ id: 'w' + Math.random(), name: 'Mark', icon: 'x', notes: '', position: [-85.5, 37.5], altitude: null, photoIds: [], createdAt: '2026-11-10T12:00:00Z', updatedAt: '2026-11-10T12:00:00Z', ...over });
const pin = (over: Partial<PhotoPin>): PhotoPin => ({ id: 'p' + Math.random(), photoId: 'x', name: 'Photo', notes: '', tags: [], position: { lng: -85.5, lat: 37.5 }, altitude: null, takenAt: null, heading: null, source: 'exif', createdAt: '2026-11-11T12:00:00Z', updatedAt: '2026-11-11T12:00:00Z', upload: 'off', ...over }) as unknown as PhotoPin;

describe('reading your existing marks', () => {
  it('turns deer-sign waypoint icons and photo tags into sign entries', () => {
    const out = signFromMarks({
      waypoints: [wp({ icon: 'rub' }), wp({ icon: 'scrape' }), wp({ icon: 'bed' }), wp({ icon: 'truck' }), wp({ icon: 'stand' })],
      pins: [pin({ tags: ['bedding'] }), pin({ tags: ['trail', 'sign'] }), pin({ tags: [] })],
    });
    expect(out.map((s) => s.sign).sort()).toEqual(['bed', 'bed', 'rub', 'scrape', 'trail']);
    for (const s of out) expect(s.kind).toBe('sign');
  });
  it('reads words in notes: bumped, shed, kill, saw', () => {
    const out = signFromMarks({
      waypoints: [wp({ notes: 'Bumped a doe here at first light' }), wp({ icon: 'flag', notes: 'found a shed' }), wp({ icon: 'flag', notes: 'Shot my first deer here' })],
      pins: [],
    });
    expect(out.map((s) => s.sign).sort()).toEqual(['bumped', 'kill', 'shed']);
  });
  it('dates a waypoint sign by when its picture was taken, falling back to the marker time', () => {
    const taken = '2026-11-08T06:42:00.000Z';
    const w = wp({ icon: 'bed', photoIds: ['a', 'b'] });
    const noPhoto = wp({ icon: 'rub', photoIds: ['c'] });
    const out = signFromMarks({
      waypoints: [w, noPhoto],
      pins: [],
      photoTakenAt: (id) => (id === 'b' ? taken : id === 'a' ? '2026-11-09T06:00:00.000Z' : null),
    });
    expect(out.find((s) => s.sign === 'bed')!.at).toBe(Date.parse(taken));
    expect(out.find((s) => s.sign === 'rub')!.at).toBe(Date.parse(noPhoto.createdAt));
  });
  it('writes a plain line of what the marks show, and nothing when there are none', () => {
    const out = signFromMarks({ waypoints: [wp({ icon: 'rub' }), wp({ icon: 'rub' }), wp({ icon: 'scrape' })], pins: [] });
    expect(markLines(out)[0]).toMatch(/2 rubs/);
    expect(markLines(out)[0]).toMatch(/1 scrape/);
    expect(markLines([])).toEqual([]);
  });
});

import { signNudges } from '../model';

describe('signNudges', () => {
  it('turns bed sign and midday sightings into bed evidence, trail sign and dawn sightings into trail evidence', () => {
    const list: Sighting[] = [
      s({ kind: 'sign', sign: 'bed', hour: 0, lngLat: [-85.5, 37.5] }),
      s({ kind: 'sign', sign: 'bumped', hour: 0, lngLat: [-85.5, 37.5] }),
      s({ kind: 'sign', sign: 'rub', hour: 0, lngLat: [-85.5, 37.5] }),
      s({ kind: 'buck', hour: 12, lngLat: [-85.5, 37.5] }),
      s({ kind: 'deer', hour: 6, lngLat: [-85.5, 37.5] }),
      s({ kind: 'sign', sign: 'food', hour: 0, lngLat: [-85.5, 37.5] }),
    ];
    const out = signNudges(list);
    expect(out.filter((n) => n.kind === 'bed')).toHaveLength(3);
    expect(out.filter((n) => n.kind === 'corridor')).toHaveLength(2);
    for (const n of out) expect(n.weight).toBeGreaterThan(0);
    expect(out.every((n) => n.weight <= 1)).toBe(true);
  });
});
