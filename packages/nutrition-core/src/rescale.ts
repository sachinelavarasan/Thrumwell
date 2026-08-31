import type { FoodItem, Macros } from './types.js';

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Linearly rescale a food item's macros to a new portion size.
 * Used by the Review screen when the user corrects the estimated grams,
 * so no second Gemini call is needed.
 */
export function rescaleItem(item: FoodItem, newGrams: number): FoodItem {
  if (item.portionGrams <= 0 || newGrams < 0) {
    return { ...item, portionGrams: Math.max(0, newGrams) };
  }
  const factor = newGrams / item.portionGrams;
  return {
    ...item,
    portionGrams: round1(newGrams),
    calories: Math.round(item.calories * factor),
    proteinG: round1(item.proteinG * factor),
    carbsG: round1(item.carbsG * factor),
    fatG: round1(item.fatG * factor),
    fiberG: round1(item.fiberG * factor),
  };
}

/** Sum a list of items into meal-level macro totals. */
export function sumMacros(items: readonly Macros[]): Macros {
  return items.reduce<Macros>(
    (acc, it) => ({
      calories: acc.calories + it.calories,
      proteinG: acc.proteinG + it.proteinG,
      carbsG: acc.carbsG + it.carbsG,
      fatG: acc.fatG + it.fatG,
      fiberG: acc.fiberG + it.fiberG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
  );
}

/** Sum items and round every field to whole numbers (for persistence). */
export function totalsRounded(items: readonly Macros[]): Macros {
  const t = sumMacros(items);
  return {
    calories: Math.round(t.calories),
    proteinG: Math.round(t.proteinG),
    carbsG: Math.round(t.carbsG),
    fatG: Math.round(t.fatG),
    fiberG: Math.round(t.fiberG),
  };
}
