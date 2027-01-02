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
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { BarChart, LineChart } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, ErrorState, ListRow, LoadingState, StatRow, Surface } from '@/components/ui';
import { DateSelector } from '@/features/calendar/date-selector';
import { todayLocal } from '@/features/food/format';
import { periodTarget, targetNotes, useDayGoals } from '@/features/goals/day-targets';
import { useGoal, useTargetHistory } from '@/features/profile/queries';
import { ActivityStats, Card, MacroSplit, NutritionAverages, targetsOf } from '@/features/progress/components';
import { formatBodyWeight, formatChange, percent, shortDate } from '@/features/progress/format';
import { GoalProgress } from '@/features/progress/overview';
import { useRecordsBetween, useReportDays, useWeighIns } from '@/features/progress/queries';
import { ShareReport } from '@/features/reports/share-sheet';
import { useSettings } from '@/features/settings/use-settings';
import { useWorkoutsBetween } from '@/features/workouts/queries';
import { RecordBadges } from '@/features/workouts/components';
import { monthLabel, monthOf, monthRange } from '@/features/workouts/format';

const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v);

/** Monthly report (plan §12). */
export default function MonthlyReportScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const today = todayLocal();
  const current = monthOf(today);
  const [month, setMonth] = useState(isMonth(params.month) && params.month <= current ? params.month : current);
  const { from, to } = monthRange(month);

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
          title: 'Monthly report',
          period: monthLabel(month),
          key: month,
          today,
          days: days.data!,
          summary: summarizePeriod({ from: from, to: to, today, days: days.data!, targetsFor, weighIns: weighIns.data! }),
          targetsFor,
          workouts: workouts.data,
          records: records.data,
          unit: settings.data!.weightUnit,
        }
      : null;
  const shareable = report && (report.summary.daysLogged > 0 || report.summary.workouts > 0);

  return (
    <ScreenContainer>
      <StackHeader title="Monthly report" right={shareable ? <ShareReport report={report} /> : null} />
      <DateSelector unit="month" value={month} onChange={setMonth} />
      {days.isError || weighIns.isError || records.isError ? (
        <ErrorState title="Couldn't build this report" />
      ) : !ready ? (
        <LoadingState />
      ) : (
        <MonthBody
          from={from}
          to={to}
          today={today}
          days={days.data!}
          weighIns={weighIns.data!}
          records={records.data!}
          targetsFor={targetsFor}
          history={history}
          goal={goal.data ?? null}
          unit={settings.data!.weightUnit}
        />
      )}
    </ScreenContainer>
  );
}

function MonthBody({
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
}) {
  const s = summarizePeriod({ from, to, today, days, targetsFor, weighIns });
  const target = periodTarget(days.map((d) => d.localDate), targetsFor);
  const unrated = s.daysLogged > 0 && s.daysWithTarget === 0;
  const trend = weightTrend(weighIns);
  const inMonth = trend.map((t, i) => ({ ...t, localDate: weighIns[i]!.localDate })).filter((t) => t.localDate >= from);
  const endKg = trend.length ? trend[trend.length - 1]!.trendKg : null;
  const progress = goalProgress({
    startKg: goal?.startWeightKg ?? null,
    currentKg: endKg,
    targetKg: goal?.targetWeightKg ?? null,
  });
  const shown = days.filter((d) => d.localDate <= today);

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

      <Card title="Daily calories">
        <BarChart
          data={days.map((d) => ({ label: String(Number(d.localDate.slice(8))), value: d.localDate <= today ? d.calories : 0 }))}
          color="calories"
          target={target?.kcal}
          accessibilityLabel={`Calories by day for ${shown.length} days. Average ${s.average?.calories ?? 0} on logged days. Target ${target?.kcal ?? 'not known'}.`}
        />
        <AppText variant="caption">
          Logged {s.daysLogged} of {s.daysElapsed} days{unrated ? '' : `; ${s.daysOnTarget} within 10% of that day’s target`}.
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
        {inMonth.length ? (
          <>
            <AppText variant="body">
              Trend {formatChange(s.weight?.changeKg ?? 0, unit)} this month · now{' '}
              {formatBodyWeight(inMonth[inMonth.length - 1]!.trendKg, unit)}
            </AppText>
            <LineChart
              data={inMonth.map((t) => ({ date: t.localDate, label: shortDate(t.localDate), value: weightFromKg(t.trendKg, unit) }))}
              accessibilityLabel={`Weight trend over ${inMonth.length} weigh-ins this month, change ${formatChange(s.weight?.changeKg ?? 0, unit)}`}
            />
          </>
        ) : (
          <AppText variant="bodySecondary">No weigh-ins this month.</AppText>
        )}
        {/* The goal is about today, so earlier months don't claim progress toward it. */}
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
          <AppText variant="bodySecondary">No new records this month.</AppText>
        )}
      </Card>
    </>
  );
}
