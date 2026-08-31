/**
 * MET (Metabolic Equivalent of Task) values for common activities, from the
 * Compendium of Physical Activities. Used to estimate calories burned when the
 * user logs a workout — no AI call needed.
 */
export const MET_TABLE = {
  // strength
  strength_light: 3.5,
  strength_moderate: 5.0,
  strength_vigorous: 6.0,
  // cardio
  walking: 3.5,
  walking_brisk: 4.3,
  jogging: 7.0,
  running: 9.8,
  running_fast: 11.5,
  cycling_light: 6.0,
  cycling_moderate: 8.0,
  cycling_vigorous: 10.0,
  swimming: 7.0,
  rowing_moderate: 7.0,
  elliptical: 5.0,
  stair_climber: 9.0,
  jump_rope: 12.3,
  hiit: 8.0,
  yoga: 2.5,
  pilates: 3.0,
  hiking: 6.0,
  basketball: 6.5,
  soccer: 7.0,
  tennis: 7.3,
} as const;

export type Activity = keyof typeof MET_TABLE;

export const ACTIVITIES = Object.keys(MET_TABLE) as Activity[];

/**
 * Estimate calories burned:  kcal = MET * 3.5 * weightKg / 200 * minutes
 * (the standard ACSM approximation). Result is rounded to a whole number.
 */
export function estimateCaloriesBurned(
  activity: Activity,
  minutes: number,
  bodyweightKg: number,
): number {
  if (minutes <= 0 || bodyweightKg <= 0) return 0;
  const met = MET_TABLE[activity];
  const kcalPerMinute = (met * 3.5 * bodyweightKg) / 200;
  return Math.round(kcalPerMinute * minutes);
}
