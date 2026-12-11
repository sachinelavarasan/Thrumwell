import { bmrMifflinStJeor, suggestTargets, tdee } from './tdee.js';
import type { ActivityLevel, GoalType, NutritionTargets, Sex } from './types.js';

/** Age in whole years from a birth year, as of `now`. */
export function ageFromBirthYear(birthYear: number, now: Date = new Date()): number {
  return Math.max(0, now.getFullYear() - birthYear);
}

export interface PlanInput {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goalType: GoalType;
}

export interface Plan extends NutritionTargets {
  /** Basal metabolic rate (Mifflin-St Jeor), kcal/day, rounded. */
  bmrKcal: number;
  /** Total daily energy expenditure = BMR × activity multiplier, rounded. */
  tdeeKcal: number;
}

/**
 * The single entry point for suggested targets: BMR → TDEE → goal-adjusted
 * calories and macros. The calorie target already includes the user's
 * activity level, so logged exercise must not be added on top of it.
 */
export function suggestPlan(input: PlanInput, now: Date = new Date()): Plan {
  const body = {
    sex: input.sex,
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    ageYears: ageFromBirthYear(input.birthYear, now),
  };
  const bmr = bmrMifflinStJeor(body);
  const tdeeKcal = tdee({ ...body, activityLevel: input.activityLevel });
  const targets = suggestTargets({ tdeeKcal, weightKg: input.weightKg, goalType: input.goalType });
  return { bmrKcal: Math.round(bmr), tdeeKcal: Math.round(tdeeKcal), ...targets };
}

/** kcal implied by macro grams (4/4/9). Used to sanity-check custom targets. */
export function macroCalories(m: { proteinG: number; carbsG: number; fatG: number }): number {
  return Math.round(m.proteinG * 4 + m.carbsG * 4 + m.fatG * 9);
}
