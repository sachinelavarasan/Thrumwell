import type { MealTemplate, MealType } from '@thrumwell/db';
import { sumMacros } from '@thrumwell/nutrition-core';

import { defaultMealFor } from '@/features/food/format';

const DAY_ORDER: readonly MealType[] = ['breakfast', 'lunch', 'snack', 'dinner'];

export interface MealSuggestion {
  id: string;
  name: string;
  calories: number;
  proteinG: number;
  leavesKcal: number;
}

/** The meal for this time of day, or the next one still empty. Null when the rest of the day is logged. */
export function nextMealToLog(
  meals: readonly { mealType: MealType; logs: readonly unknown[] }[],
  hour: number,
): MealType | null {
  const logged = new Set(meals.filter((m) => m.logs.length > 0).map((m) => m.mealType));
  return DAY_ORDER.slice(DAY_ORDER.indexOf(defaultMealFor(hour))).find((m) => !logged.has(m)) ?? null;
}

/** Lunches and dinners are interchangeable; a meal saved without a type fits anywhere. */
function suits(saved: MealType | null, wanted: MealType): boolean {
  const main = (m: MealType) => m === 'lunch' || m === 'dinner';
  return saved === null || saved === wanted || (main(saved) && main(wanted));
}

/**
 * Saved meals (one serving) that fit in the calories left, best protein match
 * first. Ties keep the incoming order: favourites, then recently used.
 */
export function suggestMeals(
  templates: readonly MealTemplate[],
  { mealType, kcalLeft, proteinLeftG }: { mealType: MealType; kcalLeft: number; proteinLeftG: number },
  limit = 2,
): MealSuggestion[] {
  const useful = (proteinG: number) => Math.min(proteinG, Math.max(0, proteinLeftG));
  return templates
    .filter((t) => suits(t.mealType, mealType))
    .map((t) => {
      const total = sumMacros(t.items);
      const calories = Math.round(total.calories / t.servings);
      return {
        id: t.id,
        name: t.name,
        calories,
        proteinG: total.proteinG / t.servings,
        leavesKcal: Math.round(kcalLeft) - calories,
      };
    })
    .filter((s) => s.leavesKcal >= 0)
    .sort((a, b) => useful(b.proteinG) - useful(a.proteinG))
    .slice(0, limit);
}
