import { describe, expect, it } from 'vitest';
import { rescaleItem, sumMacros, totalsRounded } from './rescale.js';
import type { FoodItem } from './types.js';

const rice: FoodItem = {
  name: 'cooked white rice',
  portionGrams: 100,
  calories: 130,
  proteinG: 2.7,
  carbsG: 28,
  fatG: 0.3,
  fiberG: 0.4,
};

describe('rescaleItem', () => {
  it('doubling the grams doubles every macro', () => {
    const r = rescaleItem(rice, 200);
    expect(r.portionGrams).toBe(200);
    expect(r.calories).toBe(260);
    expect(r.proteinG).toBeCloseTo(5.4);
    expect(r.carbsG).toBeCloseTo(56);
    expect(r.fatG).toBeCloseTo(0.6);
    expect(r.fiberG).toBeCloseTo(0.8);
  });

  it('halving the grams halves calories', () => {
    expect(rescaleItem(rice, 50).calories).toBe(65);
  });

  it('is safe when the original portion is zero', () => {
    const r = rescaleItem({ ...rice, portionGrams: 0 }, 120);
    expect(r.portionGrams).toBe(120);
  });
});

describe('sumMacros / totalsRounded', () => {
  it('adds items and rounds totals to whole numbers', () => {
    const items = [rice, rescaleItem(rice, 150)];
    const raw = sumMacros(items);
    expect(raw.calories).toBe(130 + 195);
    const totals = totalsRounded(items);
    expect(Number.isInteger(totals.proteinG)).toBe(true);
    expect(totals.calories).toBe(325);
  });
});
