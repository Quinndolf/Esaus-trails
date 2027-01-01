// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { TodaysHuntCard, useTodaysHunt } from '../TodaysHuntCard';
import { useEsau } from '../../esau/ui/store';
import { useHour } from '../../hour/store';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const src = { setData() {} };
const map = { getSource: () => src, addSource() {}, addLayer() {} } as never;

async function show() {
  const host = document.createElement('div');
  await act(async () => createRoot(host).render(createElement(TodaysHuntCard, { map })));
  return host;
}
afterEach(() => { useTodaysHunt.setState({ on: false }); useHour.setState({ status: 'idle', error: null }); });

describe('TodaysHuntCard states', () => {
  it('says it is reading the ground while loading, so a gray button is explained', async () => {
    useEsau.setState({ species: 'whitetail' });
    useHour.setState({ status: 'loading' });
    const host = await show();
    const btn = host.querySelector('[data-testid=todays-hunt-btn]') as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(btn.textContent).toMatch(/reading the ground/i);
  });

  it('shows what went wrong with a Try again button instead of waiting forever', async () => {
    useEsau.setState({ species: 'whitetail' });
    useHour.setState({ status: 'error', error: 'Reading the ground took too long.' });
    useTodaysHunt.setState({ on: true });
    const host = await show();
    expect(host.querySelector('[data-testid=todays-hunt-error]')?.textContent).toMatch(/too long/);
    expect(host.querySelector('[data-testid=todays-hunt-retry]')).toBeTruthy();
  });
});
