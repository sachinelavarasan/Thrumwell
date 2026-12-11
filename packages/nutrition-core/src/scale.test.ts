import { describe, expect, it } from 'vitest';
import { scaleItem } from './rescale.js';
import type { FoodItem } from './types.js';

const oats: FoodItem = {
  name: 'overnight oats',
  portionGrams: 400,
  calories: 1280,
  proteinG: 48,
  carbsG: 192,
  fatG: 36,
  fiberG: 20,
};

describe('scaleItem', () => {
  it('scales portion and every macro by the factor', () => {
    const one = scaleItem(oats, 1 / 4);
    expect(one.portionGrams).toBe(100);
    expect(one.calories).toBe(320);
    expect(one.proteinG).toBeCloseTo(12);
    expect(one.carbsG).toBeCloseTo(48);
    expect(one.fatG).toBeCloseTo(9);
    expect(one.fiberG).toBeCloseTo(5);
  });

  it('handles a multiple as well as a fraction', () => {
    expect(scaleItem(oats, 2).calories).toBe(2560);
  });

  it('scales a zero-gram item without dividing by it', () => {
    const r = scaleItem({ ...oats, portionGrams: 0 }, 0.5);
    expect(r.portionGrams).toBe(0);
    expect(r.calories).toBe(640);
  });

  it('clamps a negative factor to zero', () => {
    expect(scaleItem(oats, -1).calories).toBe(0);
  });
});
