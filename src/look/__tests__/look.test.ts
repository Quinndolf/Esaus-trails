// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { applyLook, DEFAULT_LOOK, getLook, setLook } from '../look';

describe('look', () => {
  beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.look; });

  it('defaults to the glass look', () => {
    expect(DEFAULT_LOOK).toBe('glass');
    expect(getLook()).toBe('glass');
  });

  it('applyLook stamps the look on the page root', () => {
    applyLook();
    expect(document.documentElement.dataset.look).toBe('glass');
  });

  it('remembers a saved look and ignores unknown values', () => {
    setLook('glass');
    expect(localStorage.getItem('esau.look')).toBe('glass');
    localStorage.setItem('esau.look', 'neon');
    expect(getLook()).toBe('glass');
  });
});
