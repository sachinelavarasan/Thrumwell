/**
 * One plain finding from the user's own recent days, or none. Every rule
 * needs enough logged days on both sides and a gap big enough to matter;
 * wording states what was logged and never claims a cause.
 */
import type { DayData, Targets } from './reports.js';

export type InsightKind = 'protein_rest' | 'protein_workout' | 'calories_weekend' | 'calories_weekday' | 'protein_low';

export interface InsightSide {
  value: number;
  /** Logged days behind the average. */
  days: number;
}

export interface Insight {
  kind: InsightKind;
  /** The side the finding is about (rest days, weekends…). */
  a: InsightSide;
  /** What it is compared with. For `protein_low` this is the target. */
  b: InsightSide;
}

/** Fewest logged days on each side of a comparison. */
export const MIN_INSIGHT_DAYS = 4;
/** Smallest gap worth mentioning, as a share of the larger side. */
const MIN_GAP = 0.1;

const mean = (rows: readonly DayData[], key: 'calories' | 'proteinG'): InsightSide => ({
  value: rows.length ? Math.round(rows.reduce((n, d) => n + d[key], 0) / rows.length) : 0,
  days: rows.length,
});

const isWeekend = (localDate: string) => {
  const [y, m, d] = localDate.split('-').map(Number);
  const day = new Date(y!, m! - 1, d!).getDay();
  return day === 0 || day === 6;
};

const enough = (...sides: InsightSide[]) => sides.every((s) => s.days >= MIN_INSIGHT_DAYS);
const gap = (a: number, b: number) => Math.abs(a - b) / Math.max(a, b, 1);

/** `days` should be complete days only: today's half-logged totals would skew every average. */
export function findInsight(days: readonly DayData[], targets: Targets | null): Insight | null {
  const logged = days.filter((d) => d.calories > 0);

  const workout = mean(logged.filter((d) => d.workouts > 0), 'proteinG');
  const rest = mean(logged.filter((d) => d.workouts === 0), 'proteinG');
  if (enough(workout, rest) && gap(workout.value, rest.value) >= MIN_GAP) {
    return rest.value < workout.value ? { kind: 'protein_rest', a: rest, b: workout } : { kind: 'protein_workout', a: workout, b: rest };
  }

  const weekend = mean(logged.filter((d) => isWeekend(d.localDate)), 'calories');
  const weekday = mean(logged.filter((d) => !isWeekend(d.localDate)), 'calories');
  if (enough(weekend, weekday) && gap(weekend.value, weekday.value) >= MIN_GAP) {
    return weekend.value > weekday.value
      ? { kind: 'calories_weekend', a: weekend, b: weekday }
      : { kind: 'calories_weekday', a: weekday, b: weekend };
  }

  const protein = mean(logged, 'proteinG');
  if (targets && targets.proteinG > 0 && enough(protein) && protein.value <= targets.proteinG * (1 - MIN_GAP)) {
    return { kind: 'protein_low', a: protein, b: { value: targets.proteinG, days: protein.days } };
  }
  return null;
}
