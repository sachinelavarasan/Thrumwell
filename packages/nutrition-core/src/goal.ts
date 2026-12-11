const WEEK_MS = 7 * 24 * 3600 * 1000;

export interface GoalProjectionInput {
  /** Latest bodyweight, kg. */
  currentKg: number;
  /** Goal bodyweight, kg. */
  targetKg: number;
  /** Smoothed trend, kg per week (negative = losing). */
  weeklyRateKg: number;
  /** Epoch ms to project from; defaults to now. */
  from?: number;
}

export interface GoalProjection {
  /** Weeks until `targetKg` at the current rate (0 when already there). */
  weeksRemaining: number;
  /** Epoch ms of the projected finish. */
  date: number;
}

/**
 * Project when a weight goal is reached at the current trend. Returns `null`
 * when the trend is flat or heading away from the target (no finite ETA).
 */
export function projectGoalDate(
  input: GoalProjectionInput,
): GoalProjection | null {
  const { currentKg, targetKg, weeklyRateKg, from = Date.now() } = input;
  const remaining = targetKg - currentKg;

  if (Math.abs(remaining) < 0.05) return { weeksRemaining: 0, date: from };
  if (Math.abs(weeklyRateKg) < 0.01) return null; // not moving
  if (Math.sign(remaining) !== Math.sign(weeklyRateKg)) return null; // wrong way

  const weeksRemaining = remaining / weeklyRateKg;
  return { weeksRemaining, date: from + weeksRemaining * WEEK_MS };
}
