import { weekStartOf, type BodyweightEntry, type TargetSnapshot, type WeightUnit } from '@thrumwell/db';
import { summarizePeriod, type DayData, type Targets } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BarChart } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, ErrorState, ListRow, LoadingState, StatRow, Surface } from '@/components/ui';
import { DateSelector } from '@/features/calendar/date-selector';
import { shiftDate, todayLocal } from '@/features/food/format';
import { periodTarget, targetNotes, useDayGoals } from '@/features/goals/day-targets';
import { useTargetHistory } from '@/features/profile/queries';
import { ActivityStats, Card, MacroSplit, NutritionAverages, targetsOf } from '@/features/progress/components';
import { formatChange, shortDate, weekday, weekLabel } from '@/features/progress/format';
import { useRecordsBetween, useReportDays, useWeighIns } from '@/features/progress/queries';
import { useWeekReview, WeekReviewCard } from '@/features/progress/week-review';
import { ShareReport } from '@/features/reports/share-sheet';
import { useSettings } from '@/features/settings/use-settings';
import { useWorkoutsBetween } from '@/features/workouts/queries';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Weekly report: Monday–Sunday by default (plan §12), Sunday–Saturday per the week-start setting. */
export default function WeeklyReportScreen() {
  const params = useLocalSearchParams<{ start?: string }>();
  const today = todayLocal();
  const settings = useSettings();
  const startsOn = settings.data?.weekStartsOn ?? 1;
  const [picked, setPicked] = useState(isDate(params.start) ? params.start : today);
  // Snap to the configured week start (also when the setting changes).
  const start = weekStartOf(picked, startsOn);
  const end = shiftDate(start, 6);

  const days = useReportDays(start, end);
  const weighIns = useWeighIns('', end);
  const workouts = useWorkoutsBetween(start, end);
  const records = useRecordsBetween(start, end);
  const goals = useDayGoals();
  const history = useTargetHistory().data;
  const ready = days.data && weighIns.data && goals !== undefined && history && settings.data;

  const targetsFor = (d: string) => targetsOf(goals?.(d)?.goal);
  const report =
    ready && workouts.data && records.data
      ? {
          title: 'Weekly report',
          period: weekLabel(start),
          key: start,
          today,
          days: days.data!,
          summary: summarizePeriod({ from: start, to: end, today, days: days.data!, targetsFor, weighIns: weighIns.data! }),
          targetsFor,
          workouts: workouts.data,
          records: records.data,
          unit: settings.data!.weightUnit,
        }
      : null;
  const shareable = report && (report.summary.daysLogged > 0 || report.summary.workouts > 0);

  return (
    <ScreenContainer>
      <StackHeader title="Weekly report" right={shareable ? <ShareReport report={report} /> : null} />
      <DateSelector unit="week" value={start} onChange={setPicked} />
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
          targetsFor={targetsFor}
          history={history}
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
  targetsFor,
  history,
  unit,
}: {
  start: string;
  end: string;
  today: string;
  days: DayData[];
  weighIns: BodyweightEntry[];
  /** Each day's own targets; null when not known. */
  targetsFor: (localDate: string) => Targets | null;
  history: readonly TargetSnapshot[];
  unit: WeightUnit;
}) {
  const s = summarizePeriod({
    from: start,
    to: end,
    today,
    days,
    targetsFor,
    weighIns,
  });
  const shown = days.filter((d) => d.localDate <= today);
  const target = periodTarget(days.map((d) => d.localDate), targetsFor);
  const notes = targetNotes(history, s, shortDate);
  const review = useWeekReview(start);
  const latest = end < today && shiftDate(end, 7) >= today;
  return (
    <>
      <StatRow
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
            value: s.daysLogged > 0 && s.daysWithTarget === 0 ? '—' : `${s.daysOnTarget}`,
            icon: 'target',
            color: 'positive',
          },
        ]}
      />

      {review ? <WeekReviewCard review={review} unit={unit} showFocus={latest} /> : null}

      <Card title="Daily calories">
        <BarChart
          data={days.map((d) => ({
            label: weekday(d.localDate).slice(0, 2),
            value: d.localDate <= today ? d.calories : 0,
          }))}
          color="calories"
          target={target?.kcal}
          accessibilityLabel={`Calories by day: ${shown.map((d) => `${weekday(d.localDate)} ${d.calories}`).join(', ')}. Target ${target?.kcal ?? 'not known'}.`}
        />
        <AppText variant="caption">
          {target
            ? `Dashed line: your ${target.varies ? 'average ' : ''}${target.kcal.toLocaleString('en-US')} kcal target. “On target” means within 10% of ${target.varies ? 'that day’s own target' : 'it'}. `
            : ''}
          Averages count only days you logged.
        </AppText>
        {notes.map((n) => (
          <AppText key={n} variant="caption">
            {n}
          </AppText>
        ))}
      </Card>

      {s.average ? (
        <Card title="Average per logged day">
          <NutritionAverages average={s.average} targets={s.averageTargets} />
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
