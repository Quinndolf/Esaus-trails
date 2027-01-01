import { describe, expect, it } from 'vitest';
import { nextPredawn, todaysHunt } from '../todaysHunt';
import { createConditionsModel } from '../../model/conditions';
import { createMovementModel } from '../../model/movement';
import { BOX, makeGrid, steadyForecast } from '../../model/__tests__/fixtures';
import type { GroundGrid } from '../../esau/types';

const lat = 37.5, lng = -85.5;

function farmHollow(): GroundGrid {
  const g = makeGrid((x, y) => 230 + Math.abs(x) * 0.25 + y * 0.04);
  const cover: number[] = [], crop: number[] = [];
  for (let r = 0; r < BOX.rows; r++)
    for (let c = 0; c < BOX.cols; c++) { cover.push(r >= 26 ? 82 : 41); crop.push(r >= 26 ? 1 : 0); }
  return { ...g, elevationM: Array.from(g.elevationM), cover, crop, weather: { source: 'test', hours: [] } };
}

describe('nextPredawn', () => {
  it('is this morning before sunrise, and tomorrow morning once that has passed', () => {
    const night = new Date('2026-10-25T04:00:00Z'); // midnight local, KY
    const noon = new Date('2026-10-25T16:00:00Z');
    const a = nextPredawn(night, lat, lng), b = nextPredawn(noon, lat, lng);
    expect(a.getTime()).toBeGreaterThan(night.getTime());
    expect(a.getTime() - night.getTime()).toBeLessThan(12 * 3600e3);
    expect(b.getTime()).toBeGreaterThan(noon.getTime());
    expect(b.getTime() - noon.getTime()).toBeGreaterThan(12 * 3600e3);
    expect(b.getTime() - noon.getTime()).toBeLessThan(24 * 3600e3);
  });
});

describe('todaysHunt', () => {
  const grid = farmHollow();
  const conditions = createConditionsModel(grid, steadyForecast({ tempF: 40 }));
  const movement = createMovementModel(grid);

  it('reads last night\'s beds and this morning\'s routes at pre-dawn', () => {
    const now = new Date('2026-10-25T04:00:00Z');
    const t = todaysHunt({ conditions, movement, now, center: [lng, lat] });
    expect(t.outlook.beds.length).toBeGreaterThan(0);
    expect(t.outlook.routes.length).toBeGreaterThan(0);
    expect(t.at.getTime()).toBeGreaterThan(now.getTime());
    expect(t.whenLabel).toMatch(/^(This|Tomorrow) morning/);
  });

  it('keeps only what is on screen', () => {
    const t = todaysHunt({ conditions, movement, now: new Date('2026-10-25T04:00:00Z'), center: [lng, lat],
      view: { west: 0, east: 0.001, south: 0, north: 0.001 } });
    expect(t.outlook.beds).toEqual([]);
    expect(t.outlook.routes).toEqual([]);
  });
});
