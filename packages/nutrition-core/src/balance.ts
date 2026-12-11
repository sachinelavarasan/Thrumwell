/**
 * Daily calorie balance (plan §7).
 *
 * The calorie target is derived from TDEE, which already includes the user's
 * activity level. Logged exercise is therefore shown alongside the target but
 * NOT added back to it; doing so would double-count activity.
 */
export interface CalorieBalanceInput {
  /** Daily calorie target (goal). 0 when no goal. */
  target: number;
  /** Food calories logged today. */
  eaten: number;
  /** Estimated calories burned by logged workouts / activity. */
  burned: number;
  /** Estimated total daily energy expenditure, if known. */
  tdeeKcal?: number | null;
}

export interface CalorieBalance {
  target: number;
  eaten: number;
  burned: number;
  /** target − eaten. Negative means over target. */
  remaining: number;
  /** eaten − burned: net logged calories. */
  net: number;
  /** eaten / target, unclamped (0 without a target). */
  progress: number;
  tdeeKcal: number | null;
}

export function calorieBalance({ target, eaten, burned, tdeeKcal = null }: CalorieBalanceInput): CalorieBalance {
  const t = Math.max(0, Math.round(target));
  const e = Math.max(0, Math.round(eaten));
  const b = Math.max(0, Math.round(burned));
  return {
    target: t,
    eaten: e,
    burned: b,
    remaining: t - e,
    net: e - b,
    progress: t > 0 ? e / t : 0,
    tdeeKcal: tdeeKcal ?? null,
  };
}

export interface WeighIn {
  measuredAt: number;
  weightKg: number;
}

export interface WeightChange {
  latestKg: number;
  latestAt: number;
  /** latest − baseline, rounded to 0.1 kg. */
  changeKg: number;
  /** Whole days between the baseline and the latest weigh-in. */
  spanDays: number;
}

const DAY_MS = 86_400_000;

/**
 * Change versus about `days` ago: compare the latest weigh-in with the most
 * recent one at least `days` older; if there is none, with the oldest one.
 * Null with fewer than two weigh-ins.
 */
export function weightChange(entries: readonly WeighIn[], days = 7): WeightChange | null {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => a.measuredAt - b.measuredAt);
  const latest = sorted[sorted.length - 1]!;
  const cutoff = latest.measuredAt - days * DAY_MS;
  const older = sorted.slice(0, -1);
  const baseline = [...older].reverse().find((e) => e.measuredAt <= cutoff) ?? older[0]!;
  return {
    latestKg: latest.weightKg,
    latestAt: latest.measuredAt,
    changeKg: Math.round((latest.weightKg - baseline.weightKg) * 10) / 10,
    spanDays: Math.max(0, Math.round((latest.measuredAt - baseline.measuredAt) / DAY_MS)),
  };
}
