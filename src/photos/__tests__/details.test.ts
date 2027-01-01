// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { describePhotoDetails, offsetFromMarker, photoWeather } from '../details';
import { readPhotoMeta } from '../exif';
import { jpegFile } from './fixtures';

const MARKER: [number, number] = [-84.5, 37.5];

describe('photo details for a marker', () => {
  it('says plainly when the photo carries nothing', async () => {
    const meta = await readPhotoMeta(jpegFile(null));
    const d = describePhotoDetails(meta, MARKER);
    expect(d.lines).toEqual([]);
    expect(d.empty).toMatch(/no details/i);
  });

  it('lists time, facing direction, photo spot and elevation when present', async () => {
    const meta = await readPhotoMeta(jpegFile({ lat: 37.5, lng: -84.5, altitude: 300, takenAt: '2026:11:08 06:42:10', heading: 315 }));
    const d = describePhotoDetails(meta, MARKER);
    const text = d.lines.map((l) => `${l.label}: ${l.value}`).join('\n');
    expect(text).toMatch(/Taken/);
    expect(text).toMatch(/NW/);
    expect(text).toMatch(/315/);
    expect(text).toMatch(/Photo GPS/);
    expect(d.empty).toBeNull();
  });

  it('reports how far the photo spot is from the marker, and stays quiet when it is close', () => {
    expect(offsetFromMarker({ lng: -84.5, lat: 37.5 }, MARKER)).toBeNull();
    const far = offsetFromMarker({ lng: -84.5, lat: 37.501 }, MARKER);
    expect(far).not.toBeNull();
    expect(far!.meters).toBeGreaterThan(100);
  });
});

describe('weather when the picture was taken', () => {
  const at = new Date();
  const hourly = (t0: number) => ({
    hourly: {
      time: Array.from({ length: 48 }, (_, i) => t0 + i * 3600),
      temperature_2m: Array(48).fill(41),
      wind_speed_10m: Array(48).fill(6),
      wind_direction_10m: Array(48).fill(315),
    },
  });
  it('returns wind and temperature from the history', async () => {
    const t0 = Math.floor(at.getTime() / 1000) - 24 * 3600;
    const fetcher = async () => ({ ok: true, json: async () => hourly(t0) }) as any;
    const w = await photoWeather([-84.5, 37.5], new Date(at.getTime() - 3600e3).toISOString(), fetcher);
    expect(w).toMatchObject({ tempF: 41, windMph: 6, windFrom: 315 });
  });
  it('returns null when older than the history reaches, without calling out', async () => {
    let called = false;
    const fetcher = async () => ((called = true), ({ ok: true, json: async () => ({}) }) as any);
    const w = await photoWeather([-84.5, 37.5], new Date(at.getTime() - 200 * 86400e3).toISOString(), fetcher);
    expect(w).toBeNull();
    expect(called).toBe(false);
  });
  it('returns null when the lookup fails', async () => {
    const fetcher = async () => ({ ok: false, json: async () => ({}) }) as any;
    expect(await photoWeather([-84.5, 37.5], new Date(at.getTime() - 3600e3).toISOString(), fetcher)).toBeNull();
  });
});
