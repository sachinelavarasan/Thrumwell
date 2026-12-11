import { describe, expect, it } from '@jest/globals';

import { dateLabel, defaultMealFor, eatenAtFor, formatQuantity, parsePositive, shiftDate } from './format';
import { customFoodSchema, toCustomFoodInput } from './schemas';

describe('dates', () => {
  it('shifts across month, year and leap-day boundaries', () => {
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('labels relative days and formats the rest', () => {
    const today = '2026-12-11';
    expect(dateLabel(today, today)).toBe('Today');
    expect(dateLabel('2026-12-10', today)).toBe('Yesterday');
    expect(dateLabel('2026-12-07', today)).toBe('Mon, 7 Dec');
    expect(dateLabel('2025-12-07', today)).toBe('Sun, 7 Dec 2025');
  });

  it('uses now for today and midday for other days', () => {
    const now = new Date(2026, 11, 11, 8, 30).getTime();
    expect(eatenAtFor('2026-12-11', now)).toBe(now);
    expect(eatenAtFor('2026-12-09', now)).toBe(new Date(2026, 11, 9, 12).getTime());
  });

  it('suggests a meal from the time of day', () => {
    expect(defaultMealFor(7)).toBe('breakfast');
    expect(defaultMealFor(13)).toBe('lunch');
    expect(defaultMealFor(16)).toBe('snack');
    expect(defaultMealFor(21)).toBe('dinner');
  });
});

describe('formatting & parsing', () => {
  it('formats quantities with simple plurals', () => {
    expect(formatQuantity(150, 'g')).toBe('150 g');
    expect(formatQuantity(1, 'bowl')).toBe('1 bowl');
    expect(formatQuantity(2, 'piece')).toBe('2 pieces');
    expect(formatQuantity(0.5, 'cup')).toBe('0.5 cups');
    expect(formatQuantity(2, 'tsp')).toBe('2 tsp');
  });

  it('parses positive decimals, accepting a comma', () => {
    expect(parsePositive('1,5')).toBe(1.5);
    expect(parsePositive(' 2 ')).toBe(2);
    expect(parsePositive('0')).toBeNull();
    expect(parsePositive('-1')).toBeNull();
    expect(parsePositive('abc')).toBeNull();
    expect(parsePositive('')).toBeNull();
  });
});

describe('custom food schema', () => {
  const base = {
    name: 'Laddu',
    servingUnit: 'Piece',
    servingGrams: '40',
    basis: 'serving' as const,
    calories: '180',
    protein: '4',
    carbs: '22',
    fat: '8',
    fiber: '',
  };

  it('converts per-serving values to per 100 g', () => {
    const parsed = customFoodSchema.parse(base);
    expect(toCustomFoodInput(parsed)).toEqual({
      name: 'Laddu',
      servingUnit: 'piece',
      servingGrams: 40,
      kcalPer100g: 450,
      proteinPer100g: 10,
      carbsPer100g: 55,
      fatPer100g: 20,
      fiberPer100g: 0,
    });
  });

  it('keeps per-100 g values as typed', () => {
    const parsed = customFoodSchema.parse({ ...base, basis: '100g' });
    expect(toCustomFoodInput(parsed).kcalPer100g).toBe(180);
  });

  it('rejects energy or macros that cannot fit in 100 g', () => {
    expect(customFoodSchema.safeParse({ ...base, calories: '400' }).success).toBe(false); // 1000 kcal/100 g
    expect(customFoodSchema.safeParse({ ...base, basis: '100g', protein: '60', carbs: '60' }).success).toBe(false);
    expect(customFoodSchema.safeParse({ ...base, name: '  ' }).success).toBe(false);
  });
});
