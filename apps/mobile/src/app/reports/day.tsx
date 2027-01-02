import { calorieBalance, macroSplit } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, LoadingState, StatRow } from '@/components/ui';
import { DateSelector } from '@/features/calendar/date-selector';
import { diaryOn, todayLocal } from '@/features/food/format';
import { UNKNOWN_TARGET, useDayGoal } from '@/features/goals/day-targets';
import { Card, MacroSplit, NutritionAverages, targetsOf } from '@/features/progress/components';
import { useReportDays } from '@/features/progress/queries';
import { WorkoutList } from '@/features/workouts/components';
import { useWorkoutsOnDate } from '@/features/workouts/queries';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** Daily report (plan §12). */
export default function DailyReportScreen() {
  const params = useLocalSearchParams<{ date?: string }>();
  const today = todayLocal();
  const [date, setDate] = useState(isDate(params.date) && params.date <= today ? params.date : today);
  const days = useReportDays(date, date);
  const goal = useDayGoal(date);
  const workouts = useWorkoutsOnDate(date);

  const d = days.data?.[0];
  const targets = targetsOf(goal.data);
  const net = d ? calorieBalance({ target: targets?.calories ?? 0, eaten: d.calories, burned: d.burnedKcal }).net : 0;
  return (
    <ScreenContainer>
      <StackHeader title="Daily report" />
      <DateSelector value={date} onChange={setDate} showLogged />
      {days.isError || workouts.isError ? (
        <ErrorState title="Couldn't build this report" />
      ) : !d || goal.data === undefined || !workouts.data ? (
        <LoadingState />
      ) : (
        <>
          <StatRow
            items={[
              { label: 'Eaten', value: fmt(d.calories), icon: 'silverware-fork-knife', color: 'calories' },
              { label: 'Burned (est.)', value: fmt(d.burnedKcal), icon: 'fire', color: 'activity' },
              { label: 'Net', value: fmt(net), icon: 'scale-balance', color: 'textSecondary' },
            ]}
          />
          <AppText variant="caption">Net = eaten − estimated burn. Your budget still uses eaten vs target only.</AppText>

          <Card title="Nutrition">
            <NutritionAverages average={d} targets={targets} />
            {goal.unknown ? <AppText variant="caption">{UNKNOWN_TARGET}</AppText> : null}
            <MacroSplit split={macroSplit(d)} />
            <AppText variant="caption">{d.meals === 0 ? 'No meals logged.' : `${d.meals} of 4 meals logged.`}</AppText>
          </Card>

          <Card title="Workouts">
            {workouts.data.length ? (
              <WorkoutList
                workouts={workouts.data}
                onOpen={(id) => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: id } })}
              />
            ) : (
              <AppText variant="bodySecondary">No workouts.</AppText>
            )}
          </Card>

          <Button
            label="Open diary"
            icon="book-open-outline"
            variant="secondary"
            onPress={() => router.navigate(diaryOn(date))}
            fullWidth
          />
        </>
      )}
    </ScreenContainer>
  );
}
