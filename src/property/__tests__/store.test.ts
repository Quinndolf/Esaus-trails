// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearProperty, readProperty, saveProperty } from '../store';

describe('my property (phone only)', () => {
  beforeEach(() => localStorage.clear());

  it('is empty until the hunter sets it', () => {
    expect(readProperty()).toBeNull();
  });

  it('remembers the spot and the zoom', () => {
    saveProperty({ center: [-85.3, 37.6], zoom: 15.5 });
    expect(readProperty()).toEqual({ center: [-85.3, 37.6], zoom: 15.5 });
  });

  it('ignores junk in storage', () => {
    localStorage.setItem('esau-property', '{"center":["x",1],"zoom":"no"}');
    expect(readProperty()).toBeNull();
    localStorage.setItem('esau-property', 'not json');
    expect(readProperty()).toBeNull();
  });

  it('can be cleared', () => {
    saveProperty({ center: [-85.3, 37.6], zoom: 15 });
    clearProperty();
    expect(readProperty()).toBeNull();
  });
});

describe('farm boundary', () => {
  beforeEach(() => localStorage.clear());
  const ring: [number, number][] = [[-85.3, 37.6], [-85.29, 37.6], [-85.29, 37.61]];
  it('is kept with the property', () => {
    saveProperty({ center: [-85.3, 37.6], zoom: 15, boundary: ring });
    expect(readProperty()?.boundary).toEqual(ring);
  });
  it('drops a bad boundary but keeps the property', () => {
    localStorage.setItem('esau-property', JSON.stringify({ center: [-85.3, 37.6], zoom: 15, boundary: [[1, 2]] }));
    expect(readProperty()).toEqual({ center: [-85.3, 37.6], zoom: 15 });
  });
});
