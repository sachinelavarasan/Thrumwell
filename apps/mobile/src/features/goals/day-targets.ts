import type { AppSettings, Goal } from '@thrumwell/db';
import { dayTypeTargets, type DayKind } from '@thrumwell/nutrition-core';

import { useGoal } from '@/features/profile/queries';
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

/** `useGoal()` for one day. `data` stays undefined until the goal and the day type are both known. */
export function useDayGoal(localDate: string): { data: Goal | null | undefined; kind: DayKind | null } {
  const goal = useGoal().data;
  const settings = useSettings();
  if (goal === undefined || settings.isPending) return { data: undefined, kind: null };
  if (goal === null) return { data: null, kind: null };
  const day = goalForDate(goal, settings.data, localDate);
  return { data: day.goal, kind: day.kind };
}

/** Per-day calorie target for period reports; undefined when all days are the same. */
export function calorieTargetFor(goal: Goal | null | undefined, settings: DaySettings | undefined) {
  if (!goal || !activeDayTypes(goal, settings)) return undefined;
  return (localDate: string) => goalForDate(goal, settings, localDate).goal.calorieTarget;
}
