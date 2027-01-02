import type { BodyweightEntry, Goal, TargetSnapshot, WeightUnit } from '@thrumwell/db';
import {
  goalProgress,
  summarizePeriod,
  weightFromKg,
  weightTrend,
  type DayData,
  type PersonalRecord,
  type Targets,
} from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { BarChart, LineChart } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, ErrorState, ListRow, LoadingState, StatRow, Surface } from '@/components/ui';
import { todayLocal } from '@/features/food/format';
import { periodTarget, targetNotes, useDayGoals } from '@/features/goals/day-targets';
import { useGoal, useTargetHistory } from '@/features/profile/queries';
import { ActivityStats, Card, MacroSplit, NutritionAverages, targetsOf } from '@/features/progress/components';
import { formatBodyWeight, formatChange, percent, shortDate } from '@/features/progress/format';
import { GoalProgress } from '@/features/progress/overview';
import { useRecordsBetween, useReportDays, useWeighIns } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { RecordBadges } from '@/features/workouts/components';
import { useWorkoutsBetween } from '@/features/workouts/queries';

import { calorieBars } from './report';
import { ShareReport } from './share-sheet';

/** A report over any run of days: a month, or dates the user picked. */
export function PeriodReport({
  title,
  period,
  fileKey,
  from,
  to,
  inPeriod,
  children,
}: {
  title: string;
  /** "December 2026" */
  period: string;
  /** For the shared file's name. */
  fileKey: string;
  from: string;
  to: string;
  /** "this month": finishes sentences like "No weigh-ins …". */
  inPeriod: string;
  /** What picks the period. */
  children: ReactNode;
}) {
  const today = todayLocal();
  const days = useReportDays(from, to);
  const weighIns = useWeighIns('', to);
  const records = useRecordsBetween(from, to);
  const workouts = useWorkoutsBetween(from, to);
  const goal = useGoal();
  const goals = useDayGoals();
  const history = useTargetHistory().data;
  const settings = useSettings();
  const ready =
    days.data && weighIns.data && records.data && goal.data !== undefined && goals !== undefined && history && settings.data;

  const targetsFor = (d: string) => targetsOf(goals?.(d)?.goal);
  const report =
    ready && workouts.data && records.data
      ? {
          title,
          period,
          key: fileKey,
          today,
          days: days.data!,
          summary: summarizePeriod({ from, to, today, days: days.data!, targetsFor, weighIns: weighIns.data! }),
          targetsFor,
          workouts: workouts.data,
          records: records.data,
          unit: settings.data!.weightUnit,
        }
      : null;
  const shareable = report && (report.summary.daysLogged > 0 || report.summary.workouts > 0);

  return (
    <ScreenContainer>
      <StackHeader title={title} right={shareable ? <ShareReport report={report} /> : null} />
      {children}
      {days.isError || weighIns.isError || records.isError ? (
        <ErrorState title="Couldn't build this report" />
      ) : !ready ? (
        <LoadingState />
      ) : (
        <PeriodBody
          from={from}
          to={to}
          today={today}
          days={days.data!}
          weighIns={weighIns.data!}
          records={records.data!}
          targetsFor={targetsFor}
          history={history}
          inPeriod={inPeriod}
          goal={goal.data ?? null}
          unit={settings.data!.weightUnit}
        />
      )}
    </ScreenContainer>
  );
}

function PeriodBody({
  from,
  to,
  today,
  days,
  weighIns,
  records,
  goal,
  unit,
  targetsFor,
  history,
  inPeriod,
}: {
  from: string;
  to: string;
  today: string;
  days: DayData[];
  weighIns: BodyweightEntry[];
  records: { workoutId: string; localDate: string; exerciseName: string; records: PersonalRecord[] }[];
  goal: Goal | null;
  unit: WeightUnit;
  /** Each day's own targets; null when not known. */
  targetsFor: (localDate: string) => Targets | null;
  history: readonly TargetSnapshot[];
  inPeriod: string;
}) {
  const s = summarizePeriod({ from, to, today, days, targetsFor, weighIns });
  const target = periodTarget(days.map((d) => d.localDate), targetsFor);
  const unrated = s.daysLogged > 0 && s.daysWithTarget === 0;
  const trend = weightTrend(weighIns);
  const points = trend.map((t, i) => ({ ...t, localDate: weighIns[i]!.localDate })).filter((t) => t.localDate >= from);
  const endKg = trend.length ? trend[trend.length - 1]!.trendKg : null;
  const progress = goalProgress({
    startKg: goal?.startWeightKg ?? null,
    currentKg: endKg,
    targetKg: goal?.targetWeightKg ?? null,
  });
  const bars = calorieBars(days, today);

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
          { label: 'Days logged', value: percent(s.loggingConsistency), icon: 'calendar-check', color: 'accent' },
          { label: 'On target', value: unrated ? '—' : `${s.daysOnTarget} days`, icon: 'target', color: 'positive' },
        ]}
      />

      <Card title={bars.title}>
        <BarChart
          data={bars.data}
          unit="kcal"
          color="calories"
          target={target?.kcal}
          accessibilityLabel={`${bars.caption} for ${s.daysElapsed} days. Average ${s.average?.calories ?? 0} on logged days. Target ${target?.kcal ?? 'not known'}.`}
        />
        <AppText variant="caption">
          {bars.by === 'day' ? '' : `${bars.caption}. `}Logged {s.daysLogged} of {s.daysElapsed} days{unrated ? '' : `; ${s.daysOnTarget} within 10% of that day’s target`}.
        </AppText>
        {targetNotes(history, s, shortDate).map((n) => (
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
      ) : null}

      <Card title="Weight">
        {points.length ? (
          <>
            <AppText variant="body">
              Trend {formatChange(s.weight?.changeKg ?? 0, unit)} {inPeriod} · now{' '}
              {formatBodyWeight(points[points.length - 1]!.trendKg, unit)}
            </AppText>
            <LineChart
              data={points.map((t) => ({ date: t.localDate, label: shortDate(t.localDate), value: weightFromKg(t.trendKg, unit) }))}
              accessibilityLabel={`Weight trend over ${points.length} weigh-ins ${inPeriod}, change ${formatChange(s.weight?.changeKg ?? 0, unit)}`}
            />
          </>
        ) : (
          <AppText variant="bodySecondary">No weigh-ins {inPeriod}.</AppText>
        )}
        {/* The goal is about today, so earlier periods don't claim progress toward it. */}
        {to >= today && endKg !== null && progress != null && goal?.targetWeightKg != null && goal.startWeightKg != null ? (
          <GoalProgress
            startKg={goal.startWeightKg}
            currentKg={endKg}
            targetKg={goal.targetWeightKg}
            progress={progress}
            unit={unit}
          />
        ) : null}
      </Card>

      <Card title="Workouts">
        <ActivityStats summary={s} />
        <AppText variant="caption">
          Active on {s.workoutDays} of {s.daysElapsed} days ({percent(s.workoutConsistency)}).
        </AppText>
      </Card>

      <Card title="Personal records">
        {records.length ? (
          <Surface padded={false}>
            {records.map((r, i) => (
              <ListRow
                key={`${r.workoutId}-${r.exerciseName}`}
                title={r.exerciseName}
                subtitle={shortDate(r.localDate)}
                trailing={<RecordBadges records={r.records.slice(0, 1)} />}
                onPress={() => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: r.workoutId } })}
                last={i === records.length - 1}
              />
            ))}
          </Surface>
        ) : (
          <AppText variant="bodySecondary">No new records {inPeriod}.</AppText>
        )}
      </Card>
    </>
  );
}
