// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { makeSighting } from '../model';
import { useSightings } from '../store';

beforeEach(() => {
  localStorage.clear();
  useSightings.setState({ sightings: [] });
});

describe('sightings store', () => {
  it('adds and removes, and keeps them in localStorage only', () => {
    const s = makeSighting({ at: new Date(), lngLat: [-85.5, 37.5], kind: 'doe' });
    useSightings.getState().add(s);
    expect(JSON.parse(localStorage.getItem('esau-sightings')!)).toHaveLength(1);
    useSightings.getState().remove(s.id);
    expect(useSightings.getState().sightings).toEqual([]);
    expect(JSON.parse(localStorage.getItem('esau-sightings')!)).toEqual([]);
  });
});
