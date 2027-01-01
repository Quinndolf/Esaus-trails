import { describe, expect, it } from 'vitest';
import type { GroundGrid } from '../../esau/types';
import { huntOutlook, predawn } from '../huntOutlook';
import { createMovementModel } from '../movement';
import { sunPosition } from '../sun';
import { BOX, hour, makeGrid } from './fixtures';

function farmHollow(): GroundGrid {
  const g = makeGrid((x, y) => 230 + Math.abs(x) * 0.25 + y * 0.04);
  const cover: number[] = [], crop: number[] = [];
  for (let r = 0; r < BOX.rows; r++)
    for (let c = 0; c < BOX.cols; c++) {
      cover.push(r >= 26 ? 82 : 41);
      crop.push(r >= 26 ? 1 : 0);
    }
  return { ...g, elevationM: Array.from(g.elevationM), cover, crop, weather: { source: 'test', hours: [] } };
}

const day = new Date('2026-10-25T15:00:00Z');
const lat = 37.5, lng = -85.5;

describe('predawn', () => {
  it('is about 45 minutes before sunrise, in the dark', () => {
    const t = predawn(day, lat, lng);
    expect(sunPosition(t, lat, lng).altitude).toBeLessThan(0);
    expect(sunPosition(new Date(t.getTime() + 3600e3), lat, lng).altitude).toBeGreaterThan(-12);
  });
});

describe('huntOutlook', () => {
  const grid = farmHollow();
  const model = createMovementModel(grid);
  const t = predawn(day, lat, lng);
  const h = model.at(sunPosition(t, lat, lng), hour('', { tempF: 40 }), undefined, 1, t);

  it('names where deer fed and bedded, and routes that run from food to bed', () => {
    const o = huntOutlook(h);
    expect(o.beds.length).toBeGreaterThan(0);
    expect(o.beds.length).toBeLessThanOrEqual(3);
    expect(o.routes.length).toBeGreaterThan(0);
    for (const r of o.routes) expect(r.from).not.toEqual(r.to); // a real walk, food first
    for (const r of o.routes) expect(r.to).toEqual(r.coordinates[r.coordinates.length - 1]);
    expect(o.summary).toMatch(/bed/i);
  });

  it('keeps only what is inside the screen', () => {
    const none = huntOutlook(h, { west: 0, east: 0.001, south: 0, north: 0.001 });
    expect(none.beds).toEqual([]);
    expect(none.routes).toEqual([]);
    expect(none.summary).toMatch(/nothing|no /i);
  });

  it('says so when the hunter\'s own marks changed the read', () => {
    const marked = model.at(sunPosition(t, lat, lng), hour('', { tempF: 40 }), undefined, 1, t);
    const o = huntOutlook({ ...marked, signLines: ['Your own marks changed this read: 1 of your bed or deer marks pulled bedding toward them.'] });
    expect(o.summary).toMatch(/Your own marks changed this read/);
    expect(huntOutlook({ ...marked, signLines: [] }).summary).not.toMatch(/Your own marks/);
  });
});

