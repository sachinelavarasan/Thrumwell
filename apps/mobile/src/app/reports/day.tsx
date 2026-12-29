import { calorieBalance, macroSplit } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, DateSelector, ErrorState, LoadingState, Surface } from '@/components/ui';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { useDayGoal } from '@/features/goals/day-targets';
import { Card, MacroSplit, NutritionAverages, Stats, targetsOf } from '@/features/progress/components';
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
      <DateSelector
        label={dateLabel(date, today)}
        onPrevious={() => setDate((x) => shiftDate(x, -1))}
        onNext={() => setDate((x) => shiftDate(x, 1))}
        canGoNext={date < today}
      />
      {days.isError || workouts.isError ? (
        <ErrorState title="Couldn't build this report" />
      ) : !d || goal.data === undefined || !workouts.data ? (
        <LoadingState />
      ) : (
        <>
          <Stats
            items={[
              { label: 'Eaten', value: fmt(d.calories), icon: 'silverware-fork-knife', color: 'calories' },
              { label: 'Burned (est.)', value: fmt(d.burnedKcal), icon: 'fire', color: 'activity' },
              { label: 'Net', value: fmt(net), icon: 'scale-balance', color: 'textSecondary' },
            ]}
          />
          <AppText variant="caption">Net = eaten − estimated burn. Your budget still uses eaten vs target only.</AppText>

          <Card title="Nutrition">
            <NutritionAverages average={d} targets={targets} />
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

          <Surface muted>
            <Button
              label="Open diary"
              icon="book-open-outline"
              variant="secondary"
              onPress={() => router.navigate({ pathname: '/food', params: { date } })}
            />
          </Surface>
        </>
      )}
    </ScreenContainer>
  );
}
