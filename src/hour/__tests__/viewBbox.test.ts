import { describe, expect, it } from 'vitest';
import { groundFits, viewBbox } from '../ground';

const miLat = (b: { south: number; north: number }) => (b.north - b.south) * 69;
const around = (lat: number, lng: number, halfLat: number, halfLng: number) => ({ west: lng - halfLng, east: lng + halfLng, south: lat - halfLat, north: lat + halfLat });

describe('viewBbox', () => {
  it('zoomed way in still reads about 200 acres (0.6 mi)', () => {
    const b = viewBbox(around(37, -85.7, 0.0005, 0.0006));
    expect(miLat(b)).toBeCloseTo(0.6, 2);
  });
  it('zoomed way out is capped at a few square miles (2 mi)', () => {
    const b = viewBbox(around(37, -85.7, 0.2, 0.25));
    expect(miLat(b)).toBeCloseTo(2, 2);
  });
  it('a mid zoom follows the screen and stays centered', () => {
    const v = around(37, -85.7, 0.01, 0.012);
    const b = viewBbox(v);
    expect(miLat(b)).toBeCloseTo(1.38, 2);
    expect((b.north + b.south) / 2).toBeCloseTo(37, 6);
    expect((b.east + b.west) / 2).toBeCloseTo(-85.7, 6);
  });
});

describe('viewBbox with a farm boundary', () => {
  // A farm about 0.7 mi across, west of the screen's middle.
  const farm: [number, number][] = [[-85.715, 36.995], [-85.705, 36.995], [-85.705, 37.005], [-85.715, 37.005]];
  it('reads the whole farm when the screen is on it, wherever it is panned', () => {
    const left = viewBbox(around(37, -85.712, 0.004, 0.005), farm);
    const right = viewBbox(around(37.001, -85.708, 0.004, 0.005), farm);
    expect(left).toEqual(right);
    expect(left.west).toBeLessThan(-85.715);
    expect(left.east).toBeGreaterThan(-85.705);
    expect(left.south).toBeLessThan(36.995);
    expect(left.north).toBeGreaterThan(37.005);
  });
  it('follows the screen again when it is far from the farm', () => {
    const v = around(37.2, -85.3, 0.01, 0.012);
    expect(viewBbox(v, farm)).toEqual(viewBbox(v));
  });
  it('is unchanged with no boundary or a line', () => {
    const v = around(37, -85.7, 0.01, 0.012);
    expect(viewBbox(v, null)).toEqual(viewBbox(v));
    expect(viewBbox(v, [[0, 0], [1, 1]])).toEqual(viewBbox(v));
  });
  it('still caps a huge boundary at 2 mi', () => {
    const big: [number, number][] = [[-86, 36.5], [-85, 36.5], [-85, 37.5], [-86, 37.5]];
    expect(miLat(viewBbox(around(37, -85.5, 0.01, 0.012), big))).toBeCloseTo(2, 2);
  });
});

describe('groundFits', () => {
  const g = around(37, -85.7, 0.0145, 0.018);
  it('keeps the grid when the view is near its center at the same scale', () => {
    expect(groundFits(g, around(37.002, -85.699, 0.0145, 0.018))).toBe(true);
  });
  it('reloads when you zoom in a lot or walk off the grid', () => {
    expect(groundFits(g, around(37, -85.7, 0.005, 0.006))).toBe(false);
    expect(groundFits(g, around(37.05, -85.7, 0.0145, 0.018))).toBe(false);
  });
});

describe('innerBox', () => {
  it('takes the box inside a turned screen, not the bigger box around it', async () => {
    const { innerBox } = await import('../view');
    // A square turned 45 degrees: corners at N, E, S, W.
    const b = innerBox([{ lng: 0, lat: 1 }, { lng: 1, lat: 0 }, { lng: 0, lat: -1 }, { lng: -1, lat: 0 }]);
    expect(b).toEqual({ west: -0.5, east: 0.5, south: -0.5, north: 0.5 });
    // Not turned: the box is the screen.
    expect(innerBox([{ lng: -1, lat: 1 }, { lng: 1, lat: 1 }, { lng: 1, lat: -1 }, { lng: -1, lat: -1 }])).toEqual({ west: -1, east: 1, south: -1, north: 1 });
  });
});

describe('huntBox', () => {
  it('is the screen when the screen is walkable, and a 1 mi box at its middle when zoomed out', async () => {
    const { huntBox, REACH_MI } = await import('../ground');
    const small = { west: -85.705, east: -85.695, south: 36.745, north: 36.755 }; // about 0.55 by 0.7 mi
    expect(huntBox(small)).toEqual(small);
    const wide = { west: -85.8, east: -85.6, south: 36.7, north: 36.8 }; // about 11 by 7 mi
    const h = huntBox(wide);
    expect((h.north - h.south) * 69).toBeCloseTo(REACH_MI, 1);
    expect((h.east - h.west) * 69 * Math.cos((36.75 * Math.PI) / 180)).toBeCloseTo(REACH_MI, 1);
    expect((h.west + h.east) / 2).toBeCloseTo(-85.7, 6);
    expect((h.south + h.north) / 2).toBeCloseTo(36.75, 6);
  });
});
