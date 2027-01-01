import { describe, expect, it } from 'vitest';
import type { Forecast } from '../../model/types';
import { pastWeatherUrl, conditionsFor, weatherLines } from '../history';
import type { Sighting } from '../model';

const T0 = Date.parse('2026-11-10T00:00:00Z');
/** Pressure falls 1 hPa/h for the first 12 h, then rises 1 hPa/h. */
function fc(): Forecast {
  return {
    source: 'open-meteo', lat: 37.5, lon: -85.5, fetchedAt: '2026-11-11T00:00:00Z',
    hours: Array.from({ length: 48 }, (_, k) => ({
      at: new Date(T0 + k * 3600e3).toISOString(), tempF: 40 + k / 4, windMph: 5, windFrom: k < 24 ? 200 : 300,
      pressureHpa: 1015 - (k <= 12 ? k : 24 - k),
    })),
  };
}
const sighting = (hoursIn: number, over: Partial<Sighting> = {}): Sighting => ({
  id: String(hoursIn), at: T0 + hoursIn * 3600e3, hour: 7, lngLat: [-85.5, 37.5], kind: 'deer', count: 1, windFromDeg: null, tempF: null, moon: null, source: 'hand', ...over,
});

describe('weather history', () => {
  it('asks Open-Meteo for the past days in mph and Fahrenheit', () => {
    const u = pastWeatherUrl(37.5, -85.5, 30);
    expect(u).toContain('api.open-meteo.com');
    expect(u).toContain('past_days=30');
    expect(u).toContain('surface_pressure');
    expect(u).toContain('temperature_unit=fahrenheit');
  });
  it('reports what the weather was when a sighting happened', () => {
    const c = conditionsFor(fc(), new Date(T0 + 8 * 3600e3));
    expect(c.pressureWord).toBe('rapidly falling');
    expect(c.windFromDeg).toBeCloseTo(200, 3);
    expect(c.tempF).toBeGreaterThan(40);
  });
  it('tallies sightings by pressure trend and says so in plain words', () => {
    const list = [sighting(6), sighting(8), sighting(10), sighting(30), sighting(40)];
    const lines = weatherLines(list, fc());
    expect(lines.join(' ')).toMatch(/3 of 5/);
    expect(lines.join(' ')).toMatch(/falling/);
  });
  it('says nothing with too few sightings', () => {
    expect(weatherLines([sighting(6)], fc())).toEqual([]);
  });
});
