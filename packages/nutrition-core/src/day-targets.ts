/**
 * Workout-day / rest-day targets. Carbs move from rest days to workout days;
 * protein, fat and fiber stay put. The weekly average stays on the user's
 * daily target, so training is never counted twice (TDEE already includes it).
 */
export type DayKind = 'workout' | 'rest';

export interface CarbTargets {
  calorieTarget: number;
  carbsTargetG: number;
}

export interface DayTypeTargets {
  workout: CarbTargets;
  rest: CarbTargets;
  /** Average over a week; within rounding of the base calorie target. */
  averageKcal: number;
}

/** Carb difference between a workout day and a rest day (200 kcal). */
export const DAY_TYPE_CARB_GAP_G = 50;
/** A rest day is never lowered below this. */
export const REST_DAY_MIN_KCAL = 1200;

const KCAL_PER_G_CARBS = 4;

/** Null when there is nothing to shift: no (or only) workout days, or a base target too low to take from. */
export function dayTypeTargets(base: CarbTargets, workoutDaysPerWeek: number): DayTypeTargets | null {
  const w = workoutDaysPerWeek;
  if (!Number.isInteger(w) || w <= 0 || w >= 7) return null;
  const rest = 7 - w;
  const room = Math.floor((base.calorieTarget - REST_DAY_MIN_KCAL) / KCAL_PER_G_CARBS);
  const down = Math.min(Math.round((DAY_TYPE_CARB_GAP_G * w) / 7), base.carbsTargetG, room);
  const up = Math.round((down * rest) / w);
  if (down <= 0 || up <= 0) return null;
  const shift = (g: number): CarbTargets => ({
    calorieTarget: base.calorieTarget + g * KCAL_PER_G_CARBS,
    carbsTargetG: base.carbsTargetG + g,
  });
  const targets = { workout: shift(up), rest: shift(-down) };
  return {
    ...targets,
    averageKcal: Math.round((targets.workout.calorieTarget * w + targets.rest.calorieTarget * rest) / 7),
  };
}
