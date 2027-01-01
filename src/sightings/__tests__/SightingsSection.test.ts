// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { SightingsSection } from '../SightingsSection';
import { useSightings } from '../store';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const map = { getCenter: () => ({ lng: -85.5, lat: 37.5 }) } as never;

describe('SightingsSection', () => {
  beforeEach(() => { localStorage.clear(); useSightings.setState({ sightings: [] }); });

  it('logs a buck at the middle of the map and can delete it', async () => {
    const host = document.createElement('div');
    await act(async () => createRoot(host).render(createElement(SightingsSection, { map })));
    const q = (id: string) => host.querySelector(`[data-testid=${id}]`) as HTMLElement;
    await act(async () => q('sighting-add').click());
    await act(async () => q('sighting-kind-buck').click());
    await act(async () => (host.querySelector('[aria-label=More]') as HTMLElement).click());
    await act(async () => q('sighting-save').click());
    const list = useSightings.getState().sightings;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'buck', count: 2, lngLat: [-85.5, 37.5] });
    expect(host.querySelectorAll('[data-testid=sighting-row]')).toHaveLength(1);
    await act(async () => (host.querySelector('[aria-label="Delete sighting"]') as HTMLElement).click());
    expect(useSightings.getState().sightings).toHaveLength(0);
  });
});
