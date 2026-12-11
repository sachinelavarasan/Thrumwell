import { describe, expect, it } from 'vitest';
import { foodItemFromPer100g } from './barcode.js';
import { GRAMS_PER_OUNCE, gramsFor, gramsPerUnit, nutrientForGrams, weightFromGrams } from './portion.js';

describe('portion', () => {
  it('converts quantity + unit to grams', () => {
    expect(gramsFor(150, { unit: 'g', gramsPerUnit: 1 })).toBe(150);
    expect(gramsFor(3, { unit: 'piece', gramsPerUnit: 40 })).toBe(120);
    expect(gramsFor(1.5, { unit: 'cup', gramsPerUnit: 150 })).toBe(225);
    expect(gramsFor(0.333, { unit: 'cup', gramsPerUnit: 150 })).toBe(50);
  });

  it('handles ounces as a fixed weight unit', () => {
    expect(gramsFor(4, { unit: 'oz', gramsPerUnit: 999 })).toBe(113.4);
    expect(gramsPerUnit('oz', 50)).toBe(GRAMS_PER_OUNCE);
    expect(gramsPerUnit('g', 50)).toBe(1);
    expect(gramsPerUnit('bowl', 50)).toBe(50);
    expect(weightFromGrams(113.4, 'oz')).toBe(4);
    expect(weightFromGrams(113.4, 'g')).toBe(113);
    expect(weightFromGrams(2.46, 'g')).toBe(2.5);
  });

  it('treats invalid quantities as zero', () => {
    expect(gramsFor(-1, { unit: 'g', gramsPerUnit: 1 })).toBe(0);
    expect(gramsFor(Number.NaN, { unit: 'g', gramsPerUnit: 1 })).toBe(0);
  });

  it('applies the per-100 g formula', () => {
    expect(nutrientForGrams(132, 120)).toBeCloseTo(158.4);
  });

  it('matches foodItemFromPer100g for a logged portion (3 idli)', () => {
    const idli = { calories: 132, proteinG: 4.5, carbsG: 28, fatG: 0.5, fiberG: 1.5 };
    expect(foodItemFromPer100g('Idli', idli, gramsFor(3, { unit: 'piece', gramsPerUnit: 40 }))).toEqual({
      name: 'Idli',
      portionGrams: 120,
      calories: 158,
      proteinG: 5.4,
      carbsG: 33.6,
      fatG: 0.6,
      fiberG: 1.8,
    });
  });
});
