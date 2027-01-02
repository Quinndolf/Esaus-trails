import { describe, expect, it } from 'vitest';
import type { LngLat } from '../../map/geo';
import { LONG_SIT_MS, moveNudges, sitStartedAt } from '../moveNudge';
import type { TrackPoint } from '../types';

const A: LngLat = [-85.7, 36.75];
const at = (m: number): LngLat => [A[0], A[1] + m / 111195];
const pt = (m: number, time: number, gap?: boolean): TrackPoint => ({ lngLat: at(m), time, altitude: null, ...(gap ? { gap: true } : {}) });
const H = 3600e3;
const T0 = Date.UTC(2027, 0, 2, 12, 0);

describe('sitStartedAt', () => {
  it('is when the hunter last moved more than 50 m from where they are now', () => {
    const pts = [pt(0, T0), pt(100, T0 + 10 * 60e3), pt(200, T0 + 20 * 60e3), pt(205, T0 + 30 * 60e3)];
    expect(sitStartedAt(pts)).toBe(T0 + 20 * 60e3);
  });
  it('is the start of the hunt when the hunter never moved', () => {
    expect(sitStartedAt([pt(0, T0), pt(3, T0 + 60e3)])).toBe(T0);
  });
  it('does not treat a recording gap as sitting still', () => {
    const pts = [pt(0, T0), pt(300, T0 + H, true), pt(302, T0 + 2 * H)];
    expect(sitStartedAt(pts)).toBe(T0 + H);
  });
  it('is null with nothing recorded', () => expect(sitStartedAt([])).toBeNull());
});

describe('moveNudges', () => {
  const base = { now: T0 + H, sitStart: T0, windThen: null, windNow: null, sunrise: null, sunset: null };
  it('says nothing early in a sit with steady wind', () => {
    expect(moveNudges({ ...base, windThen: 270, windNow: 280 })).toEqual([]);
  });
  it('flags a wind that swung more than 60 degrees since sitting down, across north too', () => {
    const n = moveNudges({ ...base, windThen: 350, windNow: 60 });
    expect(n.map((x) => x.id)).toEqual(['wind_swung']);
    expect(n[0].detail).toMatch(/northeast/i);
  });
  it('flags a long sit', () => {
    const n = moveNudges({ ...base, now: T0 + LONG_SIT_MS + 1 });
    expect(n.map((x) => x.id)).toEqual(['long_sit']);
  });
  it('warns when the thermals are about to flip at sunset or just after sunrise', () => {
    const sunset = T0 + 2 * H;
    expect(moveNudges({ ...base, now: sunset - 20 * 60e3, sunset }).map((x) => x.id)).toEqual(['thermal_flip']);
    expect(moveNudges({ ...base, now: sunset - 3 * H, sunset }).map((x) => x.id)).toEqual([]);
    const sunrise = T0 + 1 * H;
    expect(moveNudges({ ...base, now: sunrise + 45 * 60e3, sunrise }).map((x) => x.id)).toEqual(['thermal_flip']);
  });
  it('says move when Esau rates where you sit poorly, but not in the first 20 minutes', () => {
    const spotCall = { pct: 30, detail: 'Where you stand: no predicted deer trail within 40 yd.' };
    expect(moveNudges({ ...base, now: T0 + 10 * 60e3, spotCall }).map((x) => x.id)).toEqual([]);
    const n = moveNudges({ ...base, now: T0 + 25 * 60e3, spotCall });
    expect(n.map((x) => x.id)).toEqual(['move_spot']);
    expect(n[0].detail).toContain('no predicted deer trail');
  });
  it('never guesses: no wind data, no wind nudge', () => {
    expect(moveNudges({ ...base, windThen: null, windNow: 90 })).toEqual([]);
  });
});
