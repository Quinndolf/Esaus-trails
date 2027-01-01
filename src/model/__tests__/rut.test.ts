import { describe, expect, it } from 'vitest';
import { rutEffect } from '../rut';
import { whitetailActivity } from '../movement';
import { sunPosition } from '../sun';
import { hour } from './fixtures';

const noon = sunPosition(new Date('2026-11-12T17:30:00Z'), 37.5, -85.5);

describe('rut effect on deer movement', () => {
  it('does nothing outside the rut', () => {
    expect(rutEffect('october lull')).toEqual({ moving: 1, middayFloor: 0, funnel: 0, line: null });
    expect(rutEffect('summer').line).toBeNull();
  });
  it('seeking and chasing: bucks cruise in daylight and funnels matter', () => {
    const e = rutEffect('seeking and chasing');
    expect(e.moving).toBeGreaterThan(1.2);
    expect(e.middayFloor).toBeGreaterThan(0.2);
    expect(e.funnel).toBeGreaterThan(0);
    expect(e.line).toMatch(/cruis/i);
  });
  it('peak breeding is lockdown: less movement than chasing', () => {
    expect(rutEffect('peak breeding').moving).toBeLessThan(rutEffect('seeking and chasing').moving);
  });
  it('post-rut is quieter than normal', () => {
    expect(rutEffect('post-rut').moving).toBeLessThan(1);
  });
  it('keeps deer moving at midday during the chase, but not otherwise', () => {
    const plain = whitetailActivity(noon, hour(''));
    const chase = whitetailActivity(noon, hour(''), 1, rutEffect('seeking and chasing'));
    expect(chase.moving).toBeGreaterThan(plain.moving + 0.15);
    expect(chase.bedded).toBeLessThan(plain.bedded);
    const sum = chase.bedded + chase.moving + chase.feeding;
    expect(sum).toBeCloseTo(1, 5);
  });
});
