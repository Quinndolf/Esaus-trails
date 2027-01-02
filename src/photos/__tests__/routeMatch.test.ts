import { describe, expect, it } from 'vitest';
import { spotFromRoute } from '../routeMatch';
import type { TrackPoint } from '../../tools/types';

const pt = (t: number, lng: number, lat: number, gap = false): TrackPoint => ({ lngLat: [lng, lat], time: t * 1000, altitude: null, gap });

describe('spotFromRoute', () => {
  const route = [pt(0, -85, 37), pt(60, -85, 37.001), pt(120, -85, 37.002)];
  it('interpolates between two recorded points', () => {
    const s = spotFromRoute(30_000, [route])!;
    expect(s.lat).toBeCloseTo(37.0005, 5);
  });
  it('never crosses a recording gap', () => {
    const gapped = [pt(0, -85, 37), pt(600, -85.01, 37.01, true)];
    expect(spotFromRoute(300_000, [gapped])).toBeNull();
  });
  it('allows a short moment past the end, not a long one', () => {
    expect(spotFromRoute(120_000 + 60_000, [route])).not.toBeNull();
    expect(spotFromRoute(120_000 + 10 * 60_000, [route])).toBeNull();
  });
  it('allows a short moment before the start, not a long one', () => {
    expect(spotFromRoute(-30_000, [route])).not.toBeNull();
    expect(spotFromRoute(-20 * 60_000, [route])).toBeNull();
  });
  it('returns null for no routes or a bad time', () => {
    expect(spotFromRoute(0, [])).toBeNull();
    expect(spotFromRoute(NaN, [route])).toBeNull();
  });
  it('picks the nearest of several hunts', () => {
    const other = [pt(10_000, -86, 38), pt(10_060, -86, 38.001)];
    expect(spotFromRoute(10_030_000, [route, other])!.lng).toBeCloseTo(-86, 5);
  });
});
