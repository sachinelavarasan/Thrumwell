import type { FoodItem } from './types.js';

/** Macro figures for a 100 g reference portion, from a barcode lookup. */
export interface Per100g {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Build a `FoodItem` for `grams` of a product described per 100 g. Seeds the
 * meal form after a barcode scan; the user can then correct the portion and
 * every macro rescales linearly via `rescaleItem`.
 */
export function foodItemFromPer100g(
  name: string,
  per100g: Per100g,
  grams = 100,
): FoodItem {
  const g = Math.max(0, grams);
  const factor = g / 100;
  return {
    name,
    portionGrams: round1(g),
    calories: Math.round(per100g.calories * factor),
    proteinG: round1(per100g.proteinG * factor),
    carbsG: round1(per100g.carbsG * factor),
    fatG: round1(per100g.fatG * factor),
    fiberG: round1(per100g.fiberG * factor),
  };
}
