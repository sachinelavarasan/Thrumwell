import { describe, expect, it } from 'vitest';
import { foodItemFromPer100g } from './barcode.js';

const yogurt = {
  calories: 97,
  proteinG: 9,
  carbsG: 3.8,
  fatG: 5,
  fiberG: 0,
};

describe('foodItemFromPer100g', () => {
  it('returns the per-100g figures verbatim at 100 g', () => {
    const item = foodItemFromPer100g('Greek yogurt', yogurt, 100);
    expect(item).toMatchObject({
      name: 'Greek yogurt',
      portionGrams: 100,
      calories: 97,
      proteinG: 9,
      carbsG: 3.8,
      fatG: 5,
      fiberG: 0,
    });
  });

  it('scales linearly for a partial portion', () => {
    const item = foodItemFromPer100g('Greek yogurt', yogurt, 170);
    expect(item.portionGrams).toBe(170);
    expect(item.calories).toBe(165);
    expect(item.proteinG).toBeCloseTo(15.3);
    expect(item.fatG).toBeCloseTo(8.5);
  });

  it('defaults to a 100 g portion and clamps negatives to zero', () => {
    expect(foodItemFromPer100g('x', yogurt).portionGrams).toBe(100);
    expect(foodItemFromPer100g('x', yogurt, -5).portionGrams).toBe(0);
    expect(foodItemFromPer100g('x', yogurt, -5).calories).toBe(0);
  });
});
