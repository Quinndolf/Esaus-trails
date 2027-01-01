import { describe, expect, it } from 'vitest';
import type { GroundGrid } from '../../esau/types';
import { cellAt, cellCenter, yardsBetween } from '../geo';
import { createMovementModel, type SignNudge } from '../movement';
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
const date = new Date('2026-10-25T17:30:00Z');
const sun = sunPosition(date, 37.5, -85.5);
const wx = hour('', { tempF: 40 });

describe('marks nudge the model', () => {
  const grid = farmHollow();
  const plain = createMovementModel(grid).at(sun, wx, undefined, 1, date);
  // A spot in the timber, well away from the strongest predicted bed.
  const far = cellCenter(grid, cellAt(grid, [BOX.east - 0.0008, BOX.north - 0.0008])!);

  it('changes nothing with no marks, and says nothing', () => {
    const h = createMovementModel(grid, [], []).at(sun, wx, undefined, 1, date);
    expect(h.signLines).toEqual([]);
    expect(Array.from(h.bedding)).toEqual(Array.from(plain.bedding));
  });

  it('a bed mark raises bedding close by, modestly, and not far away', () => {
    const nudge: SignNudge = { lngLat: far, kind: 'bed', weight: 1 };
    const h = createMovementModel(grid, [], [nudge]).at(sun, wx, undefined, 1, date);
    const i = cellAt(grid, far)!;
    expect(h.bedding[i]!).toBeGreaterThan(plain.bedding[i]!);
    expect(h.bedding[i]! - plain.bedding[i]!).toBeLessThanOrEqual(0.2);
    const away = cellAt(grid, [BOX.west + 0.0005, BOX.south + 0.0085])!;
    if (yardsBetween(cellCenter(grid, away), far) > 250) expect(h.bedding[away]!).toBeCloseTo(plain.bedding[away]!, 5);
    expect(h.signLines.join(' ')).toMatch(/bed/i);
  });

  it('a trail or rub mark raises the trail odds close by', () => {
    const h = createMovementModel(grid, [], [{ lngLat: far, kind: 'corridor', weight: 1 }]).at(sun, wx, undefined, 1, date);
    const i = cellAt(grid, far)!;
    expect(h.corridor[i]!).toBeGreaterThanOrEqual(plain.corridor[i]!);
    expect(Math.max(...h.corridor)).toBeLessThanOrEqual(1);
    expect(h.signLines.join(' ')).toMatch(/trail|sign/i);
  });

  it('ignores marks outside the map', () => {
    const h = createMovementModel(grid, [], [{ lngLat: [-80, 30], kind: 'bed', weight: 1 }]).at(sun, wx, undefined, 1, date);
    expect(h.signLines).toEqual([]);
  });
});
