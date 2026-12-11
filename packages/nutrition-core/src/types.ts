/** Biological sex used by the BMR equation. */
export type Sex = 'male' | 'female';

/** Activity level buckets mapped to Mifflin-St Jeor activity multipliers. */
export type ActivityLevel =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

/** Direction of the user's current training block. */
export type GoalType = 'cut' | 'maintain' | 'bulk';

/** The four tracked macros plus fiber, in grams, for a food portion. */
export interface Macros {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

/** A single food line item as returned by Gemini or entered manually. */
export interface FoodItem extends Macros {
  name: string;
  portionGrams: number;
  confidence?: number;
}

/** Daily calorie + macro targets. */
export interface NutritionTargets {
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  fiberTargetG: number;
}
