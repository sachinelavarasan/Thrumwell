/** Grams in one avoirdupois ounce. */
export const GRAMS_PER_OUNCE = 28.349523125;

/** Weight units for food amounts (the "Food amounts" preference). Storage is always grams. */
export type FoodWeightUnit = 'g' | 'oz';

export const isWeightUnit = (unit: string): unit is FoodWeightUnit => unit === 'g' || unit === 'oz';

/** Grams in one `unit`: fixed for g/oz, otherwise the food's serving weight. */
export function gramsPerUnit(unit: string, servingGrams: number): number {
  return unit === 'g' ? 1 : unit === 'oz' ? GRAMS_PER_OUNCE : servingGrams;
}

/** Grams → amount in `unit`, for display/input (0.1 precision; whole grams above 10 g). */
export function weightFromGrams(grams: number, unit: FoodWeightUnit): number {
  if (unit === 'oz') return Math.round((grams / GRAMS_PER_OUNCE) * 10) / 10;
  return grams >= 10 ? Math.round(grams) : Math.round(grams * 10) / 10;
}

/** Units a logged quantity can be expressed in. 'g'/'oz' are weights; anything else is the food's serving unit. */
export interface PortionUnit {
  /** e.g. 'g', 'piece', 'cup', 'bowl', 'tsp'. */
  unit: string;
  /** Grams in one `unit` (ignored for 'g' and 'oz', which are fixed). */
  gramsPerUnit: number;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Grams for `quantity` of `unit`, rounded to 0.1 g. Negative / NaN → 0. */
export function gramsFor(quantity: number, unit: PortionUnit): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return round1(quantity * gramsPerUnit(unit.unit, unit.gramsPerUnit));
}

/** Nutrient amount for a portion: per-100 g value × grams / 100 (plan §8). */
export function nutrientForGrams(per100g: number, grams: number): number {
  return (per100g * grams) / 100;
}
