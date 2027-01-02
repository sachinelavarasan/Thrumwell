import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useOptionalProfiles } from '@/database/profiles-context';
import { shiftDate, todayLocal } from '@/features/food/format';
import { useDay } from '@/features/food/queries';
import { useDayGoals, type DayGoal } from '@/features/goals/day-targets';
import { saveWidget, type WidgetSnapshot } from '@/services/today-widget';

/** Days the widget stays right without the app being opened. */
export const WIDGET_DAYS = 7;

export function widgetSnapshot(input: {
  today: string;
  locked: boolean;
  eaten: { calories: number; proteinG: number };
  goals: ((localDate: string) => DayGoal | null) | null;
}): WidgetSnapshot {
  if (input.locked) return { state: 'locked' };
  if (!input.goals) return { state: 'empty' };
  const targets: Record<string, [number, number]> = {};
  for (let i = 0; i < WIDGET_DAYS; i++) {
    const date = shiftDate(input.today, i);
    const goal = input.goals(date)?.goal;
    if (goal && goal.calorieTarget > 0) targets[date] = [Math.round(goal.calorieTarget), Math.round(goal.proteinTargetG)];
  }
  return {
    state: 'ready',
    date: input.today,
    calories: Math.round(input.eaten.calories),
    proteinG: Math.round(input.eaten.proteinG),
    targets,
  };
}

/** Keeps the home screen widget in step with today's diary and targets while the app runs. */
export function useWidgetSync(): void {
  const [today, setToday] = useState(todayLocal);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setToday(todayLocal());
    });
    return () => sub.remove();
  }, []);

  const locked = Boolean(useOptionalProfiles()?.activeProfile.pin);
  const day = useDay(today);
  const goals = useDayGoals();
  // Right after midnight the query still holds the day before.
  const totals = day.isPlaceholderData ? undefined : day.data?.totals;
  const snapshot =
    totals && goals !== undefined
      ? JSON.stringify(widgetSnapshot({ today, locked, eaten: totals, goals }))
      : // Hide at once, without waiting for the diary.
        locked
        ? JSON.stringify({ state: 'locked' })
        : null;
  useEffect(() => {
    if (snapshot) saveWidget(JSON.parse(snapshot) as WidgetSnapshot);
  }, [snapshot]);
}
