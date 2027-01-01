// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { LookPicker } from '../LookPicker';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('LookPicker', () => {
  beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.look; });

  it('switches the look, saves it, and marks the chosen one', async () => {
    const host = document.createElement('div');
    await act(async () => createRoot(host).render(createElement(LookPicker)));
    const btn = (id: string) => host.querySelector(`[data-testid=look-${id}]`) as HTMLButtonElement;
    expect(btn('glass').getAttribute('aria-pressed')).toBe('true');
    await act(async () => btn('night').click());
    expect(document.documentElement.dataset.look).toBe('night');
    expect(localStorage.getItem('esau.look')).toBe('night');
    expect(btn('night').getAttribute('aria-pressed')).toBe('true');
    await act(async () => btn('journal').click());
    expect(document.documentElement.dataset.look).toBe('journal');
  });
});
