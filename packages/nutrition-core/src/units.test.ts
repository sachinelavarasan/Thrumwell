import { describe, expect, it } from 'vitest';
import { lengthFromCm, lengthToCm, lbToKg, weightFromKg, weightToKg } from './units.js';

describe('units', () => {
  it('converts weight both ways', () => {
    expect(weightFromKg(80, 'lb')).toBe(176.4);
    expect(weightToKg(176.4, 'lb')).toBe(80);
    expect(weightFromKg(80, 'kg')).toBe(80);
    expect(lbToKg(1)).toBeCloseTo(0.4536, 4);
  });

  it('converts length both ways', () => {
    expect(lengthFromCm(180, 'in')).toBe(70.9);
    expect(lengthToCm(70.9, 'in')).toBe(180.1);
    expect(lengthToCm(180, 'cm')).toBe(180);
  });

  it('round-trips within 0.1 of the stored metric value', () => {
    for (const kg of [45.3, 62.7, 80, 101.9, 150.2]) {
      expect(Math.abs(weightToKg(weightFromKg(kg, 'lb'), 'lb') - kg)).toBeLessThanOrEqual(0.1);
    }
  });
});
