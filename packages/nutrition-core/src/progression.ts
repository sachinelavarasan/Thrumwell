/**
 * What to try next on a strength exercise, by double progression: first add
 * reps inside the routine's range, then add weight and start the range again.
 * Plain arithmetic on the last session. A suggestion, never applied by itself.
 */
export interface ProgressionSet {
  reps: number | null;
  /** In the user's unit; null or 0 for bodyweight. */
  weight: number | null;
}

export interface ProgressionPlan {
  sets: number;
  repsMin: number;
  repsMax: number;
}

export type Progression =
  /** Every planned set reached the top of the range. `weight` null: bodyweight, so add reps or a harder version. */
  | { kind: 'increase'; weight: number | null }
  /** Inside the range: same weight, one more rep where possible. */
  | { kind: 'reps'; weight: number | null }
  /** Below the range: same weight until it is reached. */
  | { kind: 'hold'; weight: number | null };

/** Null without a last session to go by, or when its sets used different weights (ramps and drop sets). */
export function suggestProgression(
  last: readonly ProgressionSet[],
  plan: ProgressionPlan,
  increment: number,
): Progression | null {
  const done = last.filter((s): s is { reps: number; weight: number | null } => (s.reps ?? 0) > 0);
  if (done.length === 0) return null;
  const weight = done[0]!.weight || null;
  if (done.some((s) => (s.weight || null) !== weight)) return null;
  if (done.some((s) => s.reps < plan.repsMin)) return { kind: 'hold', weight };
  if (done.length >= plan.sets && done.every((s) => s.reps >= plan.repsMax)) {
    return { kind: 'increase', weight: weight === null ? null : Math.round((weight + increment) * 100) / 100 };
  }
  return { kind: 'reps', weight };
}
