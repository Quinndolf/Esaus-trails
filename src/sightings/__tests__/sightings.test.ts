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
