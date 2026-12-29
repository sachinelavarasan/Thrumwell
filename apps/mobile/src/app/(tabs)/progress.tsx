import {
  weekStartOf,
  type AppSettings,
  type BodyMeasurement,
  type BodyweightEntry,
  type Goal,
  type Profile,
} from '@thrumwell/db';
import {
  bmi,
  bmiCategory,
  findInsight,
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

import { LineChart } from '@/components/charts/charts';
import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import {
  AnimatedNumber,
  AppText,
  Button,
  ErrorState,
  Icon,
  LoadingState,
  PressableScale,
  Reveal,
  SectionHeader,
  SegmentedControl,
  Surface,
  type IconName,
} from '@/components/ui';
import { shiftDate, todayLocal } from '@/features/food/format';
import { useLoggingStreak } from '@/features/food/queries';
import { calorieTargetFor } from '@/features/goals/day-targets';
import { useGoal, useProfile } from '@/features/profile/queries';
import { Stats, targetsOf } from '@/features/progress/components';
import {
  BMI_LABELS,
  compareWeeks,
  formatBodyWeight,
  formatChange,
  shortDate,
} from '@/features/progress/format';
import {
  averageVsTarget,
  GoalCard,
  InsightCard,
  MeasurementsSection,
  Milestones,
  WeekTargetChart,
  type Milestone,
} from '@/features/progress/overview';
import { useMeasurements, useReportDays, useWeighIns, useWorkoutMilestones } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

type WeightWindow = 7 | 30 | 90;

/** Days searched for a pattern. */
const INSIGHT_DAYS = 28;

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
  const recent = useReportDays(shiftDate(today, -INSIGHT_DAYS), shiftDate(today, -1));
  const streak = useLoggingStreak(today);
  const workouts = useWorkoutMilestones();
  const measurements = useMeasurements();

  const failed = weighIns.isError || week.isError || lastWeek.isError || measurements.isError;
  const ready =
    settings.data &&
    profile.data !== undefined &&
    goal.data !== undefined &&
    weighIns.data &&
    week.data &&
    lastWeek.data &&
    measurements.data;

  const trend = useMemo(() => weightTrend(weighIns.data ?? []), [weighIns.data]);

  return (
    <ScreenContainer>
      <ScreenHeader title="Progress" right={<Button label="Log weight" icon="plus" onPress={() => router.push('/weight/log')} />} />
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
          measurements={measurements.data!}
          recent={recent.data ?? []}
          milestones={[
            ...(streak.data && streak.data.days >= 2
              ? [{ icon: 'fire' as const, value: `${streak.data.days} days`, label: 'Logged in a row' }]
              : []),
            ...(workouts.data?.longestRunKm
              ? [{ icon: 'run' as const, value: `${workouts.data.longestRunKm} km`, label: 'Longest run' }]
              : []),
            ...(workouts.data?.workouts
              ? [{ icon: 'dumbbell' as const, value: workouts.data.workouts.toLocaleString('en-US'), label: workouts.data.workouts === 1 ? 'Workout done' : 'Workouts done' }]
              : []),
          ]}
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
  measurements,
  recent,
  milestones,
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
  measurements: BodyMeasurement[];
  /** The last four weeks, without today. */
  recent: DayData[];
  milestones: readonly Milestone[];
}) {
  const { colors } = useTheme();
  const [windowDays, setWindowDays] = useState<WeightWindow>(30);
  const unit = settings.weightUnit;
  const lengthUnit = settings.heightUnit;
  const targets = targetsOf(goal);
  const targetFor = calorieTargetFor(goal, settings);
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
    calorieTargetFor: targetFor,
    weighIns: entries,
  });
  const vsLastWeek = compareWeeks(
    s,
    summarizePeriod({ from: shiftDate(weekStart, -7), to: shiftDate(weekStart, -1), today, days: lastWeek, targets, calorieTargetFor: targetFor }),
  );
  const dayTarget = (localDate: string) => targetFor?.(localDate) ?? targets?.calories ?? 0;
  const vsTarget = averageVsTarget(week, today, dayTarget);
  const insight = findInsight(recent, targets);
  const weekNotes = [
    targets ? 'White lines mark each day’s target.' : '',
    vsTarget?.text ? 'The comparison leaves out today.' : '',
    vsLastWeek ? `Average intake: ${vsLastWeek}.` : '',
  ].filter(Boolean);

  return (
    <>
      {latest && latestTrend ? (
        <Reveal>
          <Surface style={styles.hero}>
            <AppText variant="label" color="textSecondary">
              Trend weight
            </AppText>
            <View style={styles.valueRow} accessible accessibilityLabel={`Trend: ${formatBodyWeight(latestTrend.trendKg, unit)}`}>
              <AnimatedNumber
                variant="hero"
                value={weightFromKg(latestTrend.trendKg, unit)}
                format={(n) => String(Math.round(n * 10) / 10)}
              />
              <AppText variant="body" color="textSecondary">
                {unit}
              </AppText>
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
            <View style={[styles.chartBlock, { borderTopColor: colors.border }]}>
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
                  readings={chart.map((p) => weightFromKg(p.t.weightKg, unit))}
                  accessibilityLabel={`Weight trend over the last ${windowDays} days, now ${formatBodyWeight(latestTrend.trendKg, unit)}`}
                />
              ) : (
                <AppText variant="caption">
                  {chart.length === 1
                    ? `Only 1 weigh-in in the last ${windowDays} days — log another or switch to a wider range to see your trend.`
                    : `No weigh-ins in the last ${windowDays} days.`}
                </AppText>
              )}
              <AppText variant="caption">
                Dots are your readings; the line smooths them out. Latest reading {formatBodyWeight(latest.weightKg, unit)} on{' '}
                {shortDate(latest.localDate)}.
                {goal?.targetWeightKg != null ? ` Dashed gold line: ${formatBodyWeight(goal.targetWeightKg, unit)} goal.` : ''}
              </AppText>
              <Button label="Weight history" variant="secondary" onPress={() => router.push('/weight/history')} fullWidth />
            </View>
          </Surface>
        </Reveal>
      ) : (
        <AppText variant="bodySecondary">No weigh-ins yet. Log one to start your trend.</AppText>
      )}

      {progress != null && latestTrend && goal?.targetWeightKg != null && goal.startWeightKg != null ? (
        <Reveal index={1}>
          <GoalCard
            startKg={goal.startWeightKg}
            currentKg={latestTrend.trendKg}
            targetKg={goal.targetWeightKg}
            progress={progress}
            unit={unit}
          />
        </Reveal>
      ) : null}

      <Reveal index={2}>
        <SectionHeader title="This week" actionLabel="Full report" onAction={() => router.push('/reports/week')} />
        <Surface style={styles.card}>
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
          <WeekTargetChart days={week} today={today} targetFor={dayTarget} />
          {vsTarget?.text ? (
            <AppText variant="bodyStrong" numeric>
              {vsTarget.text}
            </AppText>
          ) : null}
          {weekNotes.length > 0 ? <AppText variant="caption">{weekNotes.join(' ')}</AppText> : null}
        </Surface>
      </Reveal>

      {insight ? (
        <Reveal index={3}>
          <SectionHeader title="A pattern in your log" />
          <InsightCard insight={insight} proteinTargetG={targets?.proteinG ?? null} />
        </Reveal>
      ) : null}

      <Reveal index={4}>
        <MeasurementsSection rows={measurements} unit={lengthUnit} />
      </Reveal>

      {milestones.length > 0 ? (
        <Reveal index={5}>
          <Milestones items={milestones} />
        </Reveal>
      ) : null}

      <Reveal index={6}>
        <SectionHeader title="Reports" />
        <View style={styles.reports}>
          <ReportTile icon="calendar-today" label="Daily report" onPress={() => router.push('/reports/day')} />
          <ReportTile icon="calendar-week" label="Weekly report" onPress={() => router.push('/reports/week')} />
          <ReportTile icon="calendar-month" label="Monthly report" onPress={() => router.push('/reports/month')} />
        </View>
      </Reveal>
    </>
  );
}

function ReportTile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      outerStyle={styles.flex}
      style={[styles.reportTile, { backgroundColor: colors.surface }]}>
      <Icon name={icon} size={24} color="accent" />
      <AppText variant="caption" color="textSecondary" align="center" numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { gap: Space.lg, padding: Space.xl, borderRadius: Radius.xl - 4 },
  chartBlock: { gap: Space.lg, paddingTop: Space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  reports: { flexDirection: 'row', gap: Space.sm },
  reportTile: { height: 84, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center', gap: Space.sm, paddingHorizontal: Space.xs },
  card: { gap: Space.lg },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.sm },
});
