import type { GoalType } from './types.js';

export interface WeightPoint {
  /** epoch milliseconds */
  t: number;
  weightKg: number;
}

export interface CheckinSuggestion {
  /** kg/week trend from a least-squares fit over the supplied points */
  weeklyRateKg: number;
  /** suggested change to the daily calorie target, kcal (0 = hold) */
  calorieAdjustment: number;
  message: string;
}

/** Least-squares slope of weightKg over time, returned in kg per week. */
export function weeklyWeightRate(points: readonly WeightPoint[]): number {
  if (points.length < 2) return 0;
  const n = points.length;
  const t0 = points[0]!.t;
  const xs = points.map((p) => (p.t - t0) / (7 * 24 * 3600 * 1000)); // weeks
  const ys = points.map((p) => p.weightKg);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - meanX) * (ys[i]! - meanY);
    den += (xs[i]! - meanX) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/** Target weekly rate window (kg/week) considered "on track" per goal. */
const TARGET_RATE: Record<GoalType, { min: number; max: number }> = {
  cut: { min: -0.9, max: -0.25 },
  maintain: { min: -0.15, max: 0.15 },
  bulk: { min: 0.1, max: 0.4 },
};

/**
 * Given recent bodyweight points (ideally 7-14 days) and the goal, suggest a
 * calorie-target nudge. ~7700 kcal per kg of bodyweight; we correct roughly a
 * third of the weekly miss to avoid overshooting.
 */
export function weeklyCheckin(
  points: readonly WeightPoint[],
  goalType: GoalType,
): CheckinSuggestion {
  const weeklyRateKg = Math.round(weeklyWeightRate(points) * 100) / 100;
  const band = TARGET_RATE[goalType];

  if (points.length < 4) {
    return { weeklyRateKg, calorieAdjustment: 0, message: 'Not enough recent weigh-ins yet — keep logging.' };
  }
  if (weeklyRateKg >= band.min && weeklyRateKg <= band.max) {
    return { weeklyRateKg, calorieAdjustment: 0, message: 'On track — hold your current targets.' };
  }

  const targetRate = weeklyRateKg < band.min ? band.min : band.max;
  const missKgPerWeek = targetRate - weeklyRateKg;
  const raw = (missKgPerWeek * 7700) / 7 / 3; // per-day, damped
  const calorieAdjustment = Math.round(raw / 25) * 25; // round to 25 kcal
  const dir = calorieAdjustment > 0 ? 'increase' : 'decrease';
  return {
    weeklyRateKg,
    calorieAdjustment,
    message: `Trend is ${weeklyRateKg} kg/week. Suggest ${dir} of ${Math.abs(calorieAdjustment)} kcal/day.`,
  };
}
