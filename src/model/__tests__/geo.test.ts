import { describe, expect, it } from 'vitest';
import { insidePolygon, type LngLat } from '../geo';

const square: LngLat[] = [[-85.3, 37.6], [-85.29, 37.6], [-85.29, 37.61], [-85.3, 37.61]];

describe('inside a polygon', () => {
  it('knows inside from outside', () => {
    expect(insidePolygon(square, [-85.295, 37.605])).toBe(true);
    expect(insidePolygon(square, [-85.285, 37.605])).toBe(false);
    expect(insidePolygon(square, [-85.295, 37.62])).toBe(false);
  });
  it('handles an L shape', () => {
    const l: LngLat[] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
    expect(insidePolygon(l, [0.5, 1.5])).toBe(true);
    expect(insidePolygon(l, [1.5, 1.5])).toBe(false);
  });
  it('contains nothing when there are fewer than three points', () => {
    expect(insidePolygon([], [0, 0])).toBe(false);
    expect(insidePolygon([[0, 0], [1, 1]], [0.5, 0.5])).toBe(false);
  });
});
