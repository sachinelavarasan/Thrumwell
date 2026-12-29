import { weekStartOf, type BodyweightEntry, type WeightUnit } from '@thrumwell/db';
import { summarizePeriod, type DayData, type Targets } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BarChart } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, DateSelector, ErrorState, ListRow, LoadingState, Surface } from '@/components/ui';
import { shiftDate, todayLocal } from '@/features/food/format';
import { calorieTargetFor } from '@/features/goals/day-targets';
import { useGoal } from '@/features/profile/queries';
import { ActivityStats, Card, MacroSplit, NutritionAverages, Stats, targetsOf } from '@/features/progress/components';
import { formatChange, weekday, weekLabel } from '@/features/progress/format';
import { useReportDays, useWeighIns } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Weekly report: Monday–Sunday by default (plan §12), Sunday–Saturday per the week-start setting. */
export default function WeeklyReportScreen() {
  const params = useLocalSearchParams<{ start?: string }>();
  const today = todayLocal();
  const settings = useSettings();
  const startsOn = settings.data?.weekStartsOn ?? 1;
  const current = weekStartOf(today, startsOn);
  const [picked, setPicked] = useState(isDate(params.start) ? params.start : today);
  // Snap to the configured week start (also when the setting changes).
  const start = weekStartOf(picked, startsOn);
  const end = shiftDate(start, 6);

  const days = useReportDays(start, end);
  const weighIns = useWeighIns('', end);
  const goal = useGoal();
  const ready = days.data && weighIns.data && goal.data !== undefined && settings.data;

  return (
    <ScreenContainer>
      <StackHeader title="Weekly report" />
      <DateSelector
        label={weekLabel(start)}
        onPrevious={() => setPicked(shiftDate(start, -7))}
        onNext={() => setPicked(shiftDate(start, 7))}
        canGoNext={start < current}
      />
      {days.isError || weighIns.isError ? (
        <ErrorState title="Couldn't build this report" />
      ) : !ready ? (
        <LoadingState />
      ) : (
        <WeekBody
          start={start}
          end={end}
          today={today}
          days={days.data!}
          weighIns={weighIns.data!}
          targets={targetsOf(goal.data)}
          targetFor={calorieTargetFor(goal.data, settings.data)}
          unit={settings.data!.weightUnit}
        />
      )}
    </ScreenContainer>
  );
}

function WeekBody({
  start,
  end,
  today,
  days,
  weighIns,
  targets,
  targetFor,
  unit,
}: {
  start: string;
  end: string;
  today: string;
  days: DayData[];
  weighIns: BodyweightEntry[];
  targets: Targets | null;
  /** Set when workout and rest days have different targets. */
  targetFor?: (localDate: string) => number;
  unit: WeightUnit;
}) {
  const s = summarizePeriod({
    from: start,
    to: end,
    today,
    days,
    targets,
    calorieTargetFor: targetFor,
    weighIns,
  });
  const shown = days.filter((d) => d.localDate <= today);
  return (
    <>
      <Stats
        items={[
          {
            label: 'Avg kcal / day',
            value: s.average ? s.average.calories.toLocaleString('en-US') : '—',
            icon: 'fire',
            color: 'calories',
          },
          {
            label: 'Days logged',
            value: `${s.daysLogged}/${s.daysElapsed}`,
            icon: 'calendar-check',
            color: 'accent',
          },
          {
            label: 'On target',
            value: `${s.daysOnTarget}`,
            icon: 'target',
            color: 'positive',
          },
        ]}
      />

      <Card title="Daily calories">
        <BarChart
          data={days.map((d) => ({
            label: weekday(d.localDate).slice(0, 2),
            value: d.localDate <= today ? d.calories : 0,
          }))}
          color="calories"
          target={targets?.calories}
          accessibilityLabel={`Calories by day: ${shown.map((d) => `${weekday(d.localDate)} ${d.calories}`).join(', ')}. Target ${targets?.calories ?? 'not set'}.`}
        />
        <AppText variant="caption">
          Dashed line: your {targetFor ? 'average ' : ''}
          {targets?.calories.toLocaleString('en-US')} kcal target. “On target” means within 10% of{' '}
          {targetFor ? 'that day’s own workout or rest target' : 'it'}. Averages count only days you logged.
        </AppText>
      </Card>

      {s.average ? (
        <Card title="Average per logged day">
          <NutritionAverages average={s.average} targets={targets} />
          <MacroSplit split={s.macroSplit} />
        </Card>
      ) : (
        <Surface muted>
          <AppText variant="bodySecondary">No food logged this week.</AppText>
        </Surface>
      )}

      <Card title="Activity">
        <ActivityStats summary={s} />
        <AppText variant="caption">
          Worked out on {s.workoutDays} of {s.daysElapsed} days. Burned calories are estimates.
        </AppText>
      </Card>

      <Card title="Weight">
        {s.weight ? (
          <AppText variant="body">
            Trend {formatChange(s.weight.changeKg, unit)} this week ({s.weight.weighIns} weigh-in
            {s.weight.weighIns === 1 ? '' : 's'}).
          </AppText>
        ) : (
          <AppText variant="bodySecondary">No weigh-ins this week.</AppText>
        )}
      </Card>

      <Surface padded={false}>
        {[...shown].reverse().map((d, i, arr) => (
          <ListRow
            key={d.localDate}
            title={`${weekday(d.localDate)} ${Number(d.localDate.slice(8))}`}
            subtitle={
              d.meals
                ? `${d.meals} meal${d.meals === 1 ? '' : 's'}${d.workouts ? ` · ${d.workouts} workout${d.workouts === 1 ? '' : 's'}` : ''}`
                : d.workouts
                  ? `${d.workouts} workout${d.workouts === 1 ? '' : 's'}`
                  : 'Nothing logged'
            }
            value={d.calories ? `${d.calories.toLocaleString('en-US')} kcal` : undefined}
            onPress={() =>
              router.push({
                pathname: '/reports/day',
                params: { date: d.localDate },
              })
            }
            last={i === arr.length - 1}
          />
        ))}
      </Surface>
    </>
  );
}
