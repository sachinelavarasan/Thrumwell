/**
 * A finished week in a few plain facts, and one small thing to aim for next.
 * Facts are only stated with enough logged days behind them. The aim is always
 * one step up from what was actually done, and never "eat less".
 */
import { isOnTarget, type DayData, type PeriodSummary, type Targets } from './reports.js';

export type WeekFact =
  | { kind: 'records'; exercises: string[] }
  /** `before`: workouts the week before; null when nothing at all was recorded then. */
  | { kind: 'workouts'; count: number; minutes: number; before: number | null }
  | { kind: 'target'; days: number; of: number }
  | { kind: 'protein'; days: number; of: number }
  | { kind: 'logged'; days: number; of: number }
  | { kind: 'weight'; changeKg: number };

export type WeekFocus =
  | { kind: 'log'; days: number; done: number }
  | { kind: 'train'; days: number; done: number; planned: number }
  | { kind: 'protein'; days: number; done: number; of: number; shortG: number }
  | { kind: 'target'; days: number; done: number; of: number }
  | { kind: 'fiber'; averageG: number; targetG: number }
  | { kind: 'keep'; done: number };

export interface WeekReview {
  facts: WeekFact[];
  focus: WeekFocus;
}

/** Fewest logged days before a week's food is judged. */
export const MIN_REVIEW_DAYS = 4;
/** Good enough: no need to push for a perfect week. */
const MOST_DAYS = 5;
/** At or near a "reach at least" target, like the on-target band for calories. */
const NEAR = 0.9;

/** Null when nothing was recorded that week. */
export function reviewWeek(input: {
  /** A finished week. */
  summary: PeriodSummary;
  previous: PeriodSummary | null;
  days: readonly DayData[];
  targetsFor: (localDate: string) => Targets | null;
  /** Days the user planned to train; 0 without a plan. */
  plannedWorkoutDays: number;
  /** Exercises with a new personal record. */
  recordExercises: readonly string[];
}): WeekReview | null {
  const { summary: s, previous } = input;
  if (s.daysLogged === 0 && s.workouts === 0 && !s.weight) return null;

  const logged = input.days.filter((d) => d.localDate >= s.from && d.localDate <= s.to && d.calories > 0);
  const rated = logged.flatMap((day) => {
    const targets = input.targetsFor(day.localDate);
    return targets && targets.calories > 0 ? [{ day, targets }] : [];
  });
  const judged = rated.length >= MIN_REVIEW_DAYS;
  const onTarget = rated.filter((r) => isOnTarget(r.day.calories, r.targets.calories)).length;
  const withProtein = rated.filter((r) => r.targets.proteinG > 0);
  const short = withProtein.filter((r) => r.day.proteinG < r.targets.proteinG * NEAR);
  const proteinDays = withProtein.length - short.length;
  const proteinJudged = withProtein.length >= MIN_REVIEW_DAYS;

  const facts: WeekFact[] = [];
  if (input.recordExercises.length > 0) facts.push({ kind: 'records', exercises: [...new Set(input.recordExercises)] });
  if (s.workouts > 0) {
    const known = previous && (previous.daysLogged > 0 || previous.workouts > 0);
    facts.push({ kind: 'workouts', count: s.workouts, minutes: s.workoutMinutes, before: known ? previous.workouts : null });
  }
  if (judged && onTarget * 2 >= rated.length) facts.push({ kind: 'target', days: onTarget, of: rated.length });
  if (proteinJudged && proteinDays * 2 >= withProtein.length) facts.push({ kind: 'protein', days: proteinDays, of: withProtein.length });
  if (s.daysLogged >= MOST_DAYS) facts.push({ kind: 'logged', days: s.daysLogged, of: s.daysElapsed });
  // One reading says nothing about a change.
  if (s.weight && s.weight.weighIns >= 2) facts.push({ kind: 'weight', changeKg: s.weight.changeKg });

  return { facts, focus: focus() };

  function focus(): WeekFocus {
    if (s.daysLogged < MIN_REVIEW_DAYS) return { kind: 'log', days: s.daysLogged + 2, done: s.daysLogged };
    if (s.workoutDays < input.plannedWorkoutDays) {
      return { kind: 'train', days: s.workoutDays + 1, done: s.workoutDays, planned: input.plannedWorkoutDays };
    }
    if (proteinJudged && proteinDays < MOST_DAYS && short.length > 0) {
      const shortG = Math.round(short.reduce((n, r) => n + r.targets.proteinG - r.day.proteinG, 0) / short.length);
      return { kind: 'protein', days: proteinDays + 1, done: proteinDays, of: withProtein.length, shortG };
    }
    if (judged && onTarget < MOST_DAYS && onTarget < rated.length) {
      return { kind: 'target', days: onTarget + 1, done: onTarget, of: rated.length };
    }
    if (s.average && s.averageTargets && s.averageTargets.fiberG > 0 && s.average.fiberG < s.averageTargets.fiberG * 0.8) {
      return { kind: 'fiber', averageG: Math.round(s.average.fiberG), targetG: s.averageTargets.fiberG };
    }
    if (s.daysLogged < MOST_DAYS) return { kind: 'log', days: s.daysLogged + 1, done: s.daysLogged };
    return { kind: 'keep', done: s.daysLogged };
  }
}
