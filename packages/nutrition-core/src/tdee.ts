import type { ActivityLevel, GoalType, NutritionTargets, Sex } from './types.js';

/** Mifflin-St Jeor activity multipliers. */
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export interface BmrInput {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
}

/**
 * Basal Metabolic Rate via the Mifflin-St Jeor equation (kcal/day).
 *   male:   10*kg + 6.25*cm - 5*age + 5
 *   female: 10*kg + 6.25*cm - 5*age - 161
 */
export function bmrMifflinStJeor({ sex, weightKg, heightCm, ageYears }: BmrInput): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  return base + (sex === 'male' ? 5 : -161);
}

/** Total Daily Energy Expenditure = BMR * activity multiplier (kcal/day). */
export function tdee(input: BmrInput & { activityLevel: ActivityLevel }): number {
  return bmrMifflinStJeor(input) * ACTIVITY_MULTIPLIERS[input.activityLevel];
}

/** Calorie delta applied to TDEE for each goal type. */
export const GOAL_CALORIE_DELTA: Record<GoalType, number> = {
  cut: -500,
  maintain: 0,
  bulk: 300,
};

/** Protein target in grams per kg of bodyweight for each goal type. */
export const GOAL_PROTEIN_G_PER_KG: Record<GoalType, number> = {
  cut: 2.2,
  maintain: 1.8,
  bulk: 1.8,
};

/** Fat target in grams per kg of bodyweight (floor for hormonal health). */
const FAT_G_PER_KG = 0.8;

/** Adequate fiber intake: 14 g per 1000 kcal (US Dietary Guidelines / IOM). */
export const FIBER_G_PER_1000_KCAL = 14;

export function fiberTargetFor(calorieTarget: number): number {
  return Math.max(0, Math.round((calorieTarget / 1000) * FIBER_G_PER_1000_KCAL));
}

export interface SuggestTargetsInput {
  tdeeKcal: number;
  weightKg: number;
  goalType: GoalType;
}

/**
 * Derive daily calorie + macro targets from TDEE and goal.
 * Protein and fat are set per bodyweight; carbs fill the remaining calories
 * (never below zero); fiber scales with calories (14 g / 1000 kcal). Values are rounded to whole numbers.
 */
export function suggestTargets({ tdeeKcal, weightKg, goalType }: SuggestTargetsInput): NutritionTargets {
  const calorieTarget = Math.round(tdeeKcal + GOAL_CALORIE_DELTA[goalType]);
  const proteinTargetG = Math.round(weightKg * GOAL_PROTEIN_G_PER_KG[goalType]);
  const fatTargetG = Math.round(weightKg * FAT_G_PER_KG);
  const kcalFromProtein = proteinTargetG * 4;
  const kcalFromFat = fatTargetG * 9;
  const carbsTargetG = Math.max(0, Math.round((calorieTarget - kcalFromProtein - kcalFromFat) / 4));
  const fiberTargetG = fiberTargetFor(calorieTarget);
  return { calorieTarget, proteinTargetG, carbsTargetG, fatTargetG, fiberTargetG };
}
