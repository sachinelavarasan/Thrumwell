import {
  MEASUREMENT_SITES,
  weekStartOf,
  type AppSettings,
  type BodyMeasurement,
  type BodyweightEntry,
  type Goal,
  type Profile,
  type WeekTotal,
} from '@thrumwell/db';
import {
  bmi,
  bmiCategory,
  goalProgress,
  summarizePeriod,
  weightFromKg,
  weightTrend,
  type DayData,
  type TrendPoint,
} from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BarChart, LineChart } from '@/components/charts/charts';
import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ErrorState,
  ListRow,
  LoadingState,
  ProgressBar,
  SegmentedControl,
  Surface,
} from '@/components/ui';
import { shiftDate, todayLocal } from '@/features/food/format';
import { useGoal, useProfile } from '@/features/profile/queries';
import { Card, MacroSplit, Stats, targetsOf } from '@/features/progress/components';
import {
  BMI_LABELS,
  compareWeeks,
  formatBodyWeight,
  formatChange,
  formatLength,
  MEASUREMENT_LABELS,
  percent,
  shortDate,
  weekday,
} from '@/features/progress/format';
import { useMeasurements, useReportDays, useWeighIns } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { useWeeklyTotals } from '@/features/workouts/queries';
import { Space } from '@/theme/tokens';

type WeightWindow = 7 | 30 | 90;

const WINDOW_OPTIONS = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
] as const satisfies readonly { value: WeightWindow; label: string }[];

export default function ProgressScreen() {
  const today = todayLocal();
  const settings = useSettings();
  const startsOn = settings.data?.weekStartsOn ?? 1;
  const weekStart = weekStartOf(today, startsOn);
  const weekEnd = shiftDate(weekStart, 6);

  const profile = useProfile();
  const goal = useGoal();
  const weighIns = useWeighIns('', today);
  const week = useReportDays(weekStart, weekEnd);
  const lastWeek = useReportDays(shiftDate(weekStart, -7), shiftDate(weekStart, -1));
  const weekly = useWeeklyTotals(8, today, startsOn);
  const measurements = useMeasurements();

  const failed = weighIns.isError || week.isError || lastWeek.isError || weekly.isError || measurements.isError;
  const ready =
    settings.data &&
    profile.data !== undefined &&
    goal.data !== undefined &&
    weighIns.data &&
    week.data &&
    lastWeek.data &&
    weekly.data &&
    measurements.data;

  const trend = useMemo(() => weightTrend(weighIns.data ?? []), [weighIns.data]);

  return (
    <ScreenContainer>
      <ScreenHeader title="Progress" />
      {failed ? (
        <ErrorState title="Couldn't load your progress" message="Your data is safe on this device. Try again." />
      ) : !ready ? (
        <LoadingState />
      ) : (
        <ProgressBody
          today={today}
          weekStart={weekStart}
          weekEnd={weekEnd}
          settings={settings.data!}
          profile={profile.data ?? null}
          goal={goal.data ?? null}
          entries={weighIns.data!}
          trend={trend}
          week={week.data!}
          lastWeek={lastWeek.data!}
          weekly={weekly.data!}
          measurements={measurements.data!}
        />
      )}
    </ScreenContainer>
  );
}

function ProgressBody({
  today,
  weekStart,
  weekEnd,
  settings,
  profile,
  goal,
  entries,
  trend,
  week,
  lastWeek,
  weekly,
  measurements,
}: {
  today: string;
  weekStart: string;
  weekEnd: string;
  settings: AppSettings;
  profile: Profile | null;
  goal: Goal | null;
  entries: BodyweightEntry[];
  trend: TrendPoint[];
  week: DayData[];
  lastWeek: DayData[];
  weekly: WeekTotal[];
  measurements: BodyMeasurement[];
}) {
  const [windowDays, setWindowDays] = useState<WeightWindow>(30);
  const unit = settings.weightUnit;
  const lengthUnit = settings.heightUnit;
  const targets = targetsOf(goal);
  const latest = entries[entries.length - 1];
  const latestTrend = trend[trend.length - 1];
  const chartFrom = shiftDate(today, -windowDays + 1);
  const chart = trend.map((t, i) => ({ t, date: entries[i]!.localDate })).filter((p) => p.date >= chartFrom);
  const weekAgo = trend
    .map((t, i) => ({ t, date: entries[i]!.localDate }))
    .filter((p) => p.date <= shiftDate(today, -7))
    .pop();
  const monthAgo = trend
    .map((t, i) => ({ t, date: entries[i]!.localDate }))
    .filter((p) => p.date <= shiftDate(today, -30))
    .pop();
  const heightCm = profile?.heightCm ?? null;
  const bmiValue = latest && heightCm ? bmi(latestTrend!.trendKg, heightCm) : null;
  const progress = goalProgress({
    startKg: goal?.startWeightKg ?? null,
    currentKg: latestTrend?.trendKg ?? null,
    targetKg: goal?.targetWeightKg ?? null,
  });
  const s = summarizePeriod({
    from: weekStart,
    to: weekEnd,
    today,
    days: week,
    targets,
    weighIns: entries,
  });
  const vsLastWeek = compareWeeks(
    s,
    summarizePeriod({ from: shiftDate(weekStart, -7), to: shiftDate(weekStart, -1), today, days: lastWeek, targets }),
  );
  const lastMeasure = measurements[0];
  const goalReached = progress != null && progress >= 1;

  return (
    <>
      <Card title="Weight" action={<Button label="Log" icon="plus" variant="ghost" onPress={() => router.push('/weight/log')} />}>
        {latest && latestTrend ? (
          <>
            <View style={styles.hero}>
              <View
                style={styles.valueRow}
                accessible
                accessibilityLabel={`Trend: ${formatBodyWeight(latestTrend.trendKg, unit)}`}>
                <AppText variant="hero" numeric>
                  {weightFromKg(latestTrend.trendKg, unit)}
                </AppText>
                <AppText variant="h3" color="textSecondary">
                  {unit}
                </AppText>
              </View>
              <AppText variant="caption">Trend weight</AppText>
            </View>
            <Stats
              items={[
                {
                  label: '7-day change',
                  value: weekAgo ? formatChange(latestTrend.trendKg - weekAgo.t.trendKg, unit) : '—',
                },
                {
                  label: '30-day change',
                  value: monthAgo ? formatChange(latestTrend.trendKg - monthAgo.t.trendKg, unit) : '—',
                },
                {
                  label: bmiValue ? BMI_LABELS[bmiCategory(bmiValue)] : 'BMI',
                  value: bmiValue ? `BMI ${bmiValue}` : '—',
                },
              ]}
            />
            <SegmentedControl
              accessibilityLabel="Weight chart range"
              value={windowDays}
              options={WINDOW_OPTIONS}
              onChange={setWindowDays}
            />
            {chart.length > 1 ? (
              <LineChart
                data={chart.map((p) => ({
                  label: shortDate(p.date),
                  detailLabel: shortDate(p.date),
                  value: weightFromKg(p.t.trendKg, unit),
                }))}
                unit={unit}
                target={goal?.targetWeightKg != null ? weightFromKg(goal.targetWeightKg, unit) : null}
                targetColor="gold"
                accessibilityLabel={`Weight trend over the last ${windowDays} days, now ${formatBodyWeight(latestTrend.trendKg, unit)}`}
              />
            ) : (
              <AppText variant="caption">
                {chart.length === 1
                  ? `Only 1 weigh-in in the last ${windowDays} days — log another or switch to a wider range to see your trend.`
                  : `No weigh-ins in the last ${windowDays} days.`}
              </AppText>
            )}
            <AppText variant="caption" color="textTertiary">
              Latest reading {formatBodyWeight(latest.weightKg, unit)} on {shortDate(latest.localDate)}. Touch and drag the
              chart to inspect points.
              {goal?.targetWeightKg != null ? ` Dashed gold line: ${formatBodyWeight(goal.targetWeightKg, unit)} goal.` : ''}
            </AppText>
          </>
        ) : (
          <AppText variant="bodySecondary">No weigh-ins yet. Log one to start your trend.</AppText>
        )}
        {progress != null && goal?.targetWeightKg != null && goal.startWeightKg != null ? (
          <View style={styles.goal}>
            <View style={styles.row}>
              <AppText variant="caption" style={styles.flex}>
                Goal {formatBodyWeight(goal.startWeightKg, unit)} → {formatBodyWeight(goal.targetWeightKg, unit)}
              </AppText>
              <AppText variant="caption" color={goalReached ? 'gold' : 'text'}>
                {goalReached ? 'Goal reached' : percent(progress)}
              </AppText>
            </View>
            <ProgressBar
              value={progress}
              target={1}
              color={goalReached ? 'gold' : 'accent'}
              accessibilityLabel={`Goal ${percent(progress)} complete`}
            />
          </View>
        ) : null}
        <Button label="Weight history" variant="secondary" onPress={() => router.push('/weight/history')} fullWidth />
      </Card>

      <Card title="This week">
        <Stats
          items={[
            {
              label: 'Avg kcal',
              value: s.average ? s.average.calories.toLocaleString('en-US') : '—',
              icon: 'fire',
              color: 'calories',
            },
            { label: 'Days logged', value: `${s.daysLogged}/${s.daysElapsed}`, icon: 'calendar-check', color: 'accent' },
            { label: 'On target', value: String(s.daysOnTarget), icon: 'target', color: 'positive' },
          ]}
        />
        <BarChart
          data={week.map((d) => ({
            label: weekday(d.localDate).slice(0, 2),
            detailLabel: shortDate(d.localDate),
            value: d.calories,
          }))}
          color="calories"
          unit="kcal"
          target={targets?.calories}
          highlight={week.findIndex((d) => d.localDate === today)}
          accessibilityLabel={`Calories this week: ${week
            .filter((d) => d.localDate <= today)
            .map((d) => `${weekday(d.localDate)} ${d.calories}`)
            .join(', ')}`}
        />
        {vsLastWeek ? (
          <AppText variant="caption" color="textSecondary">
            Average intake: {vsLastWeek}.
          </AppText>
        ) : null}
        <MacroSplit split={s.macroSplit} />
      </Card>

      <Card title="Workouts per week">
        <BarChart
          data={weekly.map((w) => ({
            label: shortDate(w.weekStart).split(' ')[0]!,
            detailLabel: `Week of ${shortDate(w.weekStart)}`,
            value: w.workouts,
          }))}
          color="activity"
          unit="workouts"
          highlight={weekly.length - 1}
          accessibilityLabel={`Workouts per week for 8 weeks: ${weekly.map((w) => w.workouts).join(', ')}`}
        />
        <AppText variant="caption" color="textTertiary">
          Tap any bar to inspect that week.
        </AppText>
      </Card>

      <Card
        title="Measurements"
        action={<Button label="Log" icon="plus" variant="ghost" onPress={() => router.push('/measurements/log')} />}>
        {lastMeasure ? (
          <>
            <AppText variant="bodySecondary">
              {MEASUREMENT_SITES.filter((k) => lastMeasure[k] != null)
                .map((k) => `${MEASUREMENT_LABELS[k]} ${formatLength(lastMeasure[k]!, lengthUnit)}`)
                .join(' · ')}
            </AppText>
            <AppText variant="caption">Last measured {shortDate(lastMeasure.localDate)}.</AppText>
          </>
        ) : (
          <AppText variant="bodySecondary">Track waist, hip, chest, arm and thigh — useful when the scale is slow.</AppText>
        )}
        <Button label="All measurements" variant="secondary" onPress={() => router.push('/measurements')} fullWidth />
      </Card>

      <Surface padded={false}>
        <ListRow icon="calendar-today" title="Daily report" onPress={() => router.push('/reports/day')} />
        <ListRow icon="calendar-week" title="Weekly report" onPress={() => router.push('/reports/week')} />
        <ListRow icon="calendar-month" title="Monthly report" onPress={() => router.push('/reports/month')} last />
      </Surface>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  goal: { gap: Space.xs },
  hero: { gap: 2 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
});
