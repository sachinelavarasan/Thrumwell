/**
 * Daily / weekly / monthly report maths (plan §12). Pure functions over
 * per-day rows the database aggregates, so the same numbers show everywhere.
 */
import { weightTrend, type TrendInput } from './body.js';

export interface DayData {
  localDate: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** Distinct meals (breakfast/lunch/…) with food logged. */
  meals: number;
  workouts: number;
  workoutMinutes: number;
  /** Estimated kcal burned by workouts. */
  burnedKcal: number;
}

export interface Targets {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface MacroAverages {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface PeriodSummary {
  from: string;
  to: string;
  /** Days in the period up to and including `today` (the denominator for consistency). */
  daysElapsed: number;
  daysLogged: number;
  /** daysLogged / daysElapsed, 0–1. */
  loggingConsistency: number;
  /** Averages over logged days only — unlogged days aren't zero-calorie days. */
  average: MacroAverages | null;
  /** Logged days with calories within ±10% of that day's own target. */
  daysOnTarget: number;
  /** Logged days whose target is known: the days `daysOnTarget` is counted from. */
  daysWithTarget: number;
  /** Mean target of the logged days, to hold `average` against. Null unless every one is known. */
  averageTargets: Targets | null;
  totalCalories: number;
  totalBurnedKcal: number;
  workouts: number;
  workoutDays: number;
  workoutMinutes: number;
  /** workoutDays / daysElapsed, 0–1. */
  workoutConsistency: number;
  /** Share of calories from protein / carbs / fat over the period (by 4/4/9 kcal per g). */
  macroSplit: { protein: number; carbs: number; fat: number } | null;
  weight: WeightSummary | null;
}

export interface WeightSummary {
  startTrendKg: number;
  endTrendKg: number;
  /** Trend change across the period, 0.1 kg. */
  changeKg: number;
  weighIns: number;
}

/** Inclusive "within ±10% of target". */
export const ON_TARGET_TOLERANCE = 0.1;

export function isOnTarget(calories: number, target: number): boolean {
  return target > 0 && calories > 0 && Math.abs(calories - target) <= target * ON_TARGET_TOLERANCE;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Macro calorie shares (sum ≈ 1); null when nothing was eaten. */
export function macroSplit(m: { proteinG: number; carbsG: number; fatG: number }): { protein: number; carbs: number; fat: number } | null {
  const p = m.proteinG * 4;
  const c = m.carbsG * 4;
  const f = m.fatG * 9;
  const total = p + c + f;
  if (total <= 0) return null;
  return { protein: r1((p / total) * 100) / 100, carbs: r1((c / total) * 100) / 100, fat: r1((f / total) * 100) / 100 };
}

/**
 * Summarise a period. `days` should contain one row per calendar day in
 * [from, to] (zeros for empty days); rows after `today` are ignored.
 * `weighIns` may include readings before `from`: they seed the trend so the
 * period's start value isn't just the first noisy reading inside it.
 */
export function summarizePeriod(input: {
  from: string;
  to: string;
  today: string;
  days: readonly DayData[];
  /** The targets that applied on a day; null when there were none or they aren't known. */
  targetsFor: (localDate: string) => Targets | null;
  weighIns?: readonly (TrendInput & { localDate: string })[];
}): PeriodSummary {
  const { from, to, today } = input;
  const days = input.days.filter((d) => d.localDate >= from && d.localDate <= to && d.localDate <= today);
  const logged = days.filter((d) => d.meals > 0 || d.calories > 0);
  const sum = (rows: readonly DayData[], k: keyof MacroAverages) => rows.reduce((n, d) => n + d[k], 0);
  const average: MacroAverages | null = logged.length
    ? {
        calories: Math.round(sum(logged, 'calories') / logged.length),
        proteinG: r1(sum(logged, 'proteinG') / logged.length),
        carbsG: r1(sum(logged, 'carbsG') / logged.length),
        fatG: r1(sum(logged, 'fatG') / logged.length),
        fiberG: r1(sum(logged, 'fiberG') / logged.length),
      }
    : null;
  const rated = logged.flatMap((day) => {
    const targets = input.targetsFor(day.localDate);
    return targets && targets.calories > 0 ? [{ day, targets }] : [];
  });
  const meanTarget = (k: keyof Targets) => Math.round(rated.reduce((n, r) => n + r.targets[k], 0) / rated.length);
  const workoutDays = days.filter((d) => d.workouts > 0).length;
  const elapsed = days.length;
  return {
    from,
    to,
    daysElapsed: elapsed,
    daysLogged: logged.length,
    loggingConsistency: elapsed ? logged.length / elapsed : 0,
    average,
    daysOnTarget: rated.filter((r) => isOnTarget(r.day.calories, r.targets.calories)).length,
    daysWithTarget: rated.length,
    averageTargets:
      rated.length > 0 && rated.length === logged.length
        ? {
            calories: meanTarget('calories'),
            proteinG: meanTarget('proteinG'),
            carbsG: meanTarget('carbsG'),
            fatG: meanTarget('fatG'),
            fiberG: meanTarget('fiberG'),
          }
        : null,
    totalCalories: Math.round(sum(days, 'calories')),
    totalBurnedKcal: Math.round(days.reduce((n, d) => n + d.burnedKcal, 0)),
    workouts: days.reduce((n, d) => n + d.workouts, 0),
    workoutDays,
    workoutMinutes: days.reduce((n, d) => n + d.workoutMinutes, 0),
    workoutConsistency: elapsed ? workoutDays / elapsed : 0,
    macroSplit: average ? macroSplit(average) : null,
    weight: input.weighIns ? periodWeight(input.weighIns, from, to) : null,
  };
}

/** Trend at the start (last value before/at `from`) vs end of the period. */
export function periodWeight(
  weighIns: readonly (TrendInput & { localDate: string })[],
  from: string,
  to: string,
): WeightSummary | null {
  const upto = weighIns.filter((w) => w.localDate <= to);
  const inside = upto.filter((w) => w.localDate >= from);
  if (inside.length === 0) return null;
  const trend = weightTrend(upto);
  const dates = [...upto].sort((a, b) => a.measuredAt - b.measuredAt).map((w) => w.localDate);
  const firstInside = dates.findIndex((d) => d >= from);
  // Baseline: trend just before the period, else the first reading inside it.
  const start = firstInside > 0 ? trend[firstInside - 1]! : trend[0]!;
  const end = trend[trend.length - 1]!;
  return {
    startTrendKg: start.trendKg,
    endTrendKg: end.trendKg,
    changeKg: r1(end.trendKg - start.trendKg),
    weighIns: inside.length,
  };
}
