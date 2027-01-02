import type { AppSettings, Goal, TargetSnapshot } from '@thrumwell/db';
import { dayTypeTargets, type DayKind, type Targets } from '@thrumwell/nutrition-core';

import { todayLocal } from '@/features/food/format';
import { useGoal, useTargetHistory } from '@/features/profile/queries';
import { useSettings } from '@/features/settings/use-settings';

type DaySettings = Pick<AppSettings, 'matchWorkoutDays' | 'trainingDays'>;

export const weekdayOf = (localDate: string) => new Date(`${localDate}T12:00:00`).getDay();

/** Workout / rest targets in effect, or null when every day has the same target. */
export function activeDayTypes(goal: Goal | null | undefined, settings: DaySettings | undefined) {
  if (!goal || !settings?.matchWorkoutDays) return null;
  return dayTypeTargets(goal, settings.trainingDays.length);
}

/**
 * The goal as it applies on one date. The day type comes from the weekdays the
 * user picked, not from logged workouts, so the target never moves mid-day.
 */
export function goalForDate(goal: Goal, settings: DaySettings | undefined, localDate: string): { goal: Goal; kind: DayKind | null } {
  const types = activeDayTypes(goal, settings);
  if (!types) return { goal, kind: null };
  const kind: DayKind = settings!.trainingDays.includes(weekdayOf(localDate)) ? 'workout' : 'rest';
  return { goal: { ...goal, ...types[kind] }, kind };
}

export interface DayGoal {
  goal: Goal;
  kind: DayKind | null;
}

/**
 * The goal on any date. Today and later follow the current goal; an earlier
 * day keeps the targets it had then. Null for days before the first record:
 * those targets were not kept, and today's would be a guess.
 */
export function dayGoals(
  goal: Goal,
  settings: DaySettings | undefined,
  history: readonly TargetSnapshot[],
  today: string,
): (localDate: string) => DayGoal | null {
  return (localDate) => {
    if (localDate >= today) return goalForDate(goal, settings, localDate);
    const then = history.findLast((h) => h.localDate <= localDate);
    if (!then) return null;
    const { calorieTarget, proteinTargetG, carbsTargetG, fatTargetG, fiberTargetG, tdeeKcal } = then;
    return goalForDate(
      { ...goal, calorieTarget, proteinTargetG, carbsTargetG, fatTargetG, fiberTargetG, tdeeKcal },
      then,
      localDate,
    );
  };
}

/** `dayGoals` for this account: undefined while loading, null without a goal. */
export function useDayGoals(): ReturnType<typeof dayGoals> | null | undefined {
  const goal = useGoal().data;
  const settings = useSettings();
  const history = useTargetHistory().data;
  if (goal === undefined || settings.isPending || history === undefined) return undefined;
  return goal && dayGoals(goal, settings.data, history, todayLocal());
}

/** The goal on one day. `unknown`: there is a goal, but this day's targets weren't recorded. */
export function useDayGoal(localDate: string): { data: Goal | null | undefined; kind: DayKind | null; unknown: boolean } {
  const goals = useDayGoals();
  if (!goals) return { data: goals, kind: null, unknown: false };
  const day = goals(localDate);
  return { data: day?.goal ?? null, kind: day?.kind ?? null, unknown: !day };
}

export const UNKNOWN_TARGET = 'No target was recorded for this day.';

/** Average calorie target over a period, for a single line on a chart. Null when no day has one. */
export function periodTarget(
  dates: readonly string[],
  targetsFor: (localDate: string) => Targets | null,
): { kcal: number; varies: boolean } | null {
  const known = dates.flatMap((d) => targetsFor(d)?.calories ?? []);
  if (known.length === 0) return null;
  return { kcal: Math.round(known.reduce((a, b) => a + b, 0) / known.length), varies: new Set(known).size > 1 };
}

/** What a report has to say about its targets: days without one, and a change during the period. */
export function targetNotes(
  history: readonly TargetSnapshot[],
  { from, to, daysLogged, daysWithTarget }: { from: string; to: string; daysLogged: number; daysWithTarget: number },
  formatDate: (localDate: string) => string,
): string[] {
  const notes: string[] = [];
  const unrated = daysLogged - daysWithTarget;
  const first = history[0];
  if (unrated > 0 && first) {
    notes.push(
      `Targets are recorded from ${formatDate(first.localDate)}, so ${unrated} earlier logged day${unrated === 1 ? ' isn’t' : 's aren’t'} compared.`,
    );
  }
  const inside = history.filter((h) => h.localDate > from && h.localDate <= to);
  const start = history.findLast((h) => h.localDate <= from) ?? inside[0];
  const end = inside[inside.length - 1];
  if (start && end && start.calorieTarget !== end.calorieTarget) {
    const kcal = (n: number) => n.toLocaleString('en-US');
    notes.push(`Your daily target went from ${kcal(start.calorieTarget)} to ${kcal(end.calorieTarget)} kcal.`);
  }
  return notes;
}
