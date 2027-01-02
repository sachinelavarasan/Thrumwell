import type { AppSettings, BodyMeasurement, BodyweightEntry, Goal, HeightUnit, Profile, WeightUnit } from '@thrumwell/db';
import { MEASUREMENT_SITES, weekStartOf } from '@thrumwell/db';
import {
  bmi,
  bmiCategory,
  findInsight,
  goalProgress,
  lengthFromCm,
  summarizePeriod,
  weightFromKg,
  weightTrend,
} from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/charts/charts';
import {
  AnimatedNumber,
  AppText,
  BentoGrid,
  EmptyState,
  ErrorState,
  Icon,
  ListRow,
  LoadingState,
  PressableScale,
  Reveal,
  SectionHeader,
  SegmentedControl,
  StatRow,
  Surface,
  Tile,
} from '@/components/ui';
import { shiftDate } from '@/features/food/format';
import { useLoggingStreak } from '@/features/food/queries';
import { targetNotes, useDayGoals } from '@/features/goals/day-targets';
import { useTargetHistory } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { targetsOf } from './components';
import {
  BMI_LABELS,
  compareWeeks,
  formatBodyWeight,
  formatChange,
  formatLength,
  formatLengthChange,
  MEASUREMENT_LABELS,
  shortDate,
} from './format';
import {
  averageVsTarget,
  GoalProgress,
  InsightCard,
  measurementChanges,
  Milestones,
  siteHistory,
  WeekTargetChart,
  type Milestone,
  type SiteChange,
} from './overview';
import { useMeasurements, useReportDays, useWeighIns, useWorkoutMilestones } from './queries';

const FAILED = { title: "Couldn't load your progress", message: 'Your data is safe on this device. Try again.' };

/** Days searched for a pattern. */
const INSIGHT_DAYS = 28;

type WeighIn = { date: string; weightKg: number; trendKg: number; id: string };

/** Every weigh-in with its smoothed trend, oldest first. */
function useTrend(today: string) {
  const query = useWeighIns('', today);
  const points = useMemo<WeighIn[] | undefined>(() => {
    const entries = query.data;
    if (!entries) return undefined;
    return weightTrend(entries).map((t, i) => ({
      date: entries[i]!.localDate,
      id: entries[i]!.id,
      weightKg: t.weightKg,
      trendKg: t.trendKg,
    }));
  }, [query.data]);
  return { points, entries: query.data as BodyweightEntry[] | undefined, isError: query.isError };
}

/** Trend now against the last weigh-in at least `days` ago; null without one. */
function changeOver(points: readonly WeighIn[], today: string, days: number): number | null {
  const then = points.filter((p) => p.date <= shiftDate(today, -days)).pop();
  return then ? points[points.length - 1]!.trendKg - then.trendKg : null;
}

/** Distance to the target weight, or nothing when no goal weight is set. */
function WeightGoal({ goal, currentKg, unit }: { goal: Goal | null; currentKg: number; unit: WeightUnit }) {
  if (goal?.startWeightKg == null || goal.targetWeightKg == null) return null;
  const progress = goalProgress({ startKg: goal.startWeightKg, currentKg, targetKg: goal.targetWeightKg });
  if (progress == null) return null;
  return (
    <GoalProgress startKg={goal.startWeightKg} currentKg={currentKg} targetKg={goal.targetWeightKg} progress={progress} unit={unit} />
  );
}

// ───────────────────────────── overview ─────────────────────────────

export function OverviewSection({
  today,
  settings,
  goal,
  onWeight,
}: {
  today: string;
  settings: AppSettings;
  goal: Goal | null;
  onWeight: () => void;
}) {
  const weekStart = weekStartOf(today, settings.weekStartsOn);
  const weekEnd = shiftDate(weekStart, 6);
  const { points, entries, isError } = useTrend(today);
  const week = useReportDays(weekStart, weekEnd);
  const lastWeek = useReportDays(shiftDate(weekStart, -7), shiftDate(weekStart, -1));
  const recent = useReportDays(shiftDate(today, -INSIGHT_DAYS), shiftDate(today, -1));
  const streak = useLoggingStreak(today);
  const workouts = useWorkoutMilestones();
  const goals = useDayGoals();
  const history = useTargetHistory().data;

  if (isError || week.isError || lastWeek.isError) return <ErrorState {...FAILED} />;
  if (!points || !entries || !week.data || !lastWeek.data || goals === undefined || !history) return <LoadingState />;

  const unit = settings.weightUnit;
  const targetsFor = (localDate: string) => targetsOf(goals?.(localDate)?.goal);
  const s = summarizePeriod({
    from: weekStart,
    to: weekEnd,
    today,
    days: week.data,
    targetsFor,
    weighIns: entries,
  });
  const vsLastWeek = compareWeeks(
    s,
    summarizePeriod({
      from: shiftDate(weekStart, -7),
      to: shiftDate(weekStart, -1),
      today,
      days: lastWeek.data,
      targetsFor,
    }),
  );
  const dayTarget = (localDate: string) => targetsFor(localDate)?.calories ?? 0;
  const vsTarget = averageVsTarget(week.data, today, dayTarget);
  const weekNotes = [
    goal ? 'Dark lines mark each day’s target.' : '',
    vsTarget?.text ? 'The comparison leaves out today.' : '',
    vsLastWeek ? `Average intake: ${vsLastWeek}.` : '',
    ...targetNotes(history, s, shortDate),
  ].filter(Boolean);
  const last28 = summarizePeriod({
    from: shiftDate(today, -INSIGHT_DAYS),
    to: shiftDate(today, -1),
    today,
    days: recent.data ?? [],
    targetsFor,
  });
  const insight = findInsight(recent.data ?? [], last28.averageTargets);
  const done = workouts.data?.workouts ?? 0;
  const milestones: Milestone[] = [
    ...(streak.data && streak.data.days >= 2
      ? [{ icon: 'fire' as const, value: `${streak.data.days} days`, label: 'Logged in a row' }]
      : []),
    ...(workouts.data?.longestRunKm
      ? [{ icon: 'run' as const, value: `${workouts.data.longestRunKm} km`, label: 'Longest run' }]
      : []),
    ...(done
      ? [{ icon: 'dumbbell' as const, value: done.toLocaleString('en-US'), label: done === 1 ? 'Workout done' : 'Workouts done' }]
      : []),
  ];

  return (
    <>
      <Reveal>
        <WeightSummary points={points} today={today} unit={unit} goal={goal} onPress={onWeight} />
      </Reveal>

      <Reveal index={1}>
        <SectionHeader title="This week" actionLabel="Full report" onAction={() => router.push('/reports/week')} />
        <View style={styles.block}>
          <StatRow
            items={[
              {
                label: 'Avg kcal',
                value: s.average ? s.average.calories.toLocaleString('en-US') : '—',
                icon: 'fire',
                color: 'calories',
              },
              { label: 'Days logged', value: `${s.daysLogged}/${s.daysElapsed}`, icon: 'calendar-check', color: 'accent' },
              { label: 'On target', value: s.daysLogged > 0 && s.daysWithTarget === 0 ? '—' : String(s.daysOnTarget), icon: 'target', color: 'positive' },
            ]}
          />
          <Surface style={styles.block}>
            {vsTarget?.text ? (
              <AppText variant="h3" numeric>
                {vsTarget.text}
              </AppText>
            ) : null}
            <WeekTargetChart days={week.data} today={today} targetFor={dayTarget} />
            {weekNotes.length > 0 ? <AppText variant="caption">{weekNotes.join(' ')}</AppText> : null}
          </Surface>
        </View>
      </Reveal>

      {insight ? (
        <Reveal index={2}>
          <SectionHeader title="A pattern in your log" />
          <InsightCard insight={insight} proteinTargetG={last28.averageTargets ? (goal?.proteinTargetG ?? null) : null} />
        </Reveal>
      ) : null}

      {milestones.length > 0 ? (
        <Reveal index={3}>
          <Milestones items={milestones} />
        </Reveal>
      ) : null}

      <Reveal index={4}>
        <SectionHeader title="Reports" />
        <BentoGrid columns={3}>
          <Tile icon="calendar-today" tone="accent" label="Daily" accessibilityLabel="Daily report" onPress={() => router.push('/reports/day')} />
          <Tile icon="calendar-week" tone="accent" label="Weekly" accessibilityLabel="Weekly report" onPress={() => router.push('/reports/week')} />
          <Tile icon="calendar-month" tone="accent" label="Monthly" accessibilityLabel="Monthly report" onPress={() => router.push('/reports/month')} />
        </BentoGrid>
      </Reveal>
    </>
  );
}

/** The one-glance answer: weight now, where it is heading, how far to go. Opens the Weight section. */
function WeightSummary({
  points,
  today,
  unit,
  goal,
  onPress,
}: {
  points: readonly WeighIn[];
  today: string;
  unit: WeightUnit;
  goal: Goal | null;
  onPress: () => void;
}) {
  const { colors, card } = useTheme();
  const latest = points[points.length - 1];
  if (!latest) return <EmptyWeight />;
  const month = changeOver(points, today, 30);
  const week = changeOver(points, today, 7);
  const change =
    month !== null
      ? `${formatChange(month, unit)} in 30 days`
      : week !== null
        ? `${formatChange(week, unit)} in 7 days`
        : 'Keep logging to see a change';
  return (
    <View style={[styles.summary, card, { backgroundColor: colors.surface }]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Trend weight ${formatBodyWeight(latest.trendKg, unit)}, ${change}`}
        accessibilityHint="Opens your weight chart"
        onPress={onPress}
        style={styles.summaryTop}>
        <View style={styles.flex}>
          <AppText variant="bodySecondary">Trend weight</AppText>
          <View style={styles.valueRow}>
            <AppText variant="hero" numeric>
              {weightFromKg(latest.trendKg, unit)}
            </AppText>
            <AppText variant="body" color="textSecondary">
              {unit}
            </AppText>
          </View>
          <AppText variant="bodySecondary" numeric>
            {change}
          </AppText>
        </View>
        <Icon name="chevron-right" size={22} color="textTertiary" />
      </PressableScale>
      <WeightGoal goal={goal} currentKg={latest.trendKg} unit={unit} />
    </View>
  );
}

const EmptyWeight = () => <EmptyState icon="scale-bathroom" title="No weigh-ins yet" message="Log one to start your trend." />;

// ───────────────────────────── weight ─────────────────────────────

type WeightWindow = 7 | 30 | 90 | 0;
const WINDOW_OPTIONS = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 0, label: 'All' },
] as const satisfies readonly { value: WeightWindow; label: string }[];

/** Weigh-ins listed here; the rest are one tap away. */
const RECENT = 5;

export function WeightSection({
  today,
  unit,
  goal,
  profile,
}: {
  today: string;
  unit: WeightUnit;
  goal: Goal | null;
  profile: Profile | null;
}) {
  const [windowDays, setWindowDays] = useState<WeightWindow>(30);
  const { points, isError } = useTrend(today);
  if (isError) return <ErrorState {...FAILED} />;
  if (!points) return <LoadingState />;
  const latest = points[points.length - 1];
  if (!latest) return <EmptyWeight />;

  const chart = windowDays ? points.filter((p) => p.date > shiftDate(today, -windowDays)) : points;
  const range = windowDays ? `the last ${windowDays} days` : 'all your weigh-ins';
  const targetKg = goal?.targetWeightKg ?? null;
  const week = changeOver(points, today, 7);
  const month = changeOver(points, today, 30);
  const bmiValue = profile?.heightCm ? bmi(latest.trendKg, profile.heightCm) : null;
  const recent = points.slice(-RECENT).reverse();

  return (
    <>
      <Reveal>
        <View style={styles.block}>
          <View>
            <AppText variant="bodySecondary">Trend weight</AppText>
            <View style={styles.valueRow} accessible accessibilityLabel={`Trend: ${formatBodyWeight(latest.trendKg, unit)}`}>
              <AnimatedNumber
                variant="hero"
                value={weightFromKg(latest.trendKg, unit)}
                format={(n) => String(Math.round(n * 10) / 10)}
              />
              <AppText variant="body" color="textSecondary">
                {unit}
              </AppText>
            </View>
          </View>
          <StatRow
            items={[
              { label: '7-day change', value: week === null ? '—' : formatChange(week, unit) },
              { label: '30-day change', value: month === null ? '—' : formatChange(month, unit) },
              { label: bmiValue ? BMI_LABELS[bmiCategory(bmiValue)] : 'BMI', value: bmiValue ? `BMI ${bmiValue}` : '—' },
            ]}
          />
        </View>
      </Reveal>

      <Reveal index={1}>
        <Surface hero style={styles.block}>
          <SegmentedControl
            accessibilityLabel="Weight chart range"
            value={windowDays}
            options={WINDOW_OPTIONS}
            onChange={setWindowDays}
          />
          {chart.length > 1 ? (
            <>
              <LineChart
                height={188}
                data={chart.map((p) => ({ date: p.date, label: shortDate(p.date), value: weightFromKg(p.trendKg, unit) }))}
                unit={unit}
                target={targetKg === null ? null : weightFromKg(targetKg, unit)}
                targetColor="gold"
                readings={chart.map((p) => weightFromKg(p.weightKg, unit))}
                accessibilityLabel={`Weight trend over ${range}, from ${formatBodyWeight(chart[0]!.trendKg, unit)} to ${formatBodyWeight(latest.trendKg, unit)}`}
              />
              <AppText variant="caption">
                Dots are your readings. The line smooths them, so one high or low day doesn’t swing it.
                {targetKg === null ? '' : ` The dashed line is your ${formatBodyWeight(targetKg, unit)} goal.`}
              </AppText>
            </>
          ) : (
            <AppText variant="bodySecondary">
              {chart.length === 1
                ? `Only 1 weigh-in in ${range}. Log another${windowDays ? ' or pick a wider range' : ''} to see your trend.`
                : `No weigh-ins in ${range}.`}
            </AppText>
          )}
        </Surface>
      </Reveal>

      <Reveal index={2}>
        <WeightGoal goal={goal} currentKg={latest.trendKg} unit={unit} />
      </Reveal>

      <Reveal index={3}>
        <SectionHeader title="Weigh-ins" actionLabel="See all" onAction={() => router.push('/weight/history')} />
        <Surface padded={false}>
          {recent.map((p, i) => (
            <ListRow
              key={p.id}
              title={formatBodyWeight(p.weightKg, unit)}
              value={shortDate(p.date)}
              onPress={() => router.push({ pathname: '/weight/log', params: { id: p.id } })}
              last={i === recent.length - 1}
            />
          ))}
        </Surface>
      </Reveal>
    </>
  );
}

// ───────────────────────────── measurements ─────────────────────────────

export function MeasurementsSection({ unit }: { unit: HeightUnit }) {
  const list = useMeasurements();
  const [picked, setPicked] = useState<SiteChange['site'] | null>(null);
  if (list.isError) return <ErrorState {...FAILED} />;
  if (!list.data) return <LoadingState />;
  const rows = list.data;
  const changes = measurementChanges(rows);
  const shown = changes.find((c) => c.site === picked) ?? changes[0];
  if (!shown) {
    return (
      <EmptyState
        icon="tape-measure"
        title="No measurements yet"
        message="Track waist, hip, chest, arm and thigh. They often show progress when the scale is slow to move."
        actionLabel="Log measurements"
        onAction={() => router.push('/measurements/log')}
      />
    );
  }
  return (
    <>
      <Reveal>
        <SiteChart rows={rows} site={shown.site} unit={unit} />
      </Reveal>

      <Reveal index={1}>
        <BentoGrid>
          {changes.map((c) => {
            const on = c.site === shown.site;
            const change = c.changeCm === null ? 'Measured once' : formatLengthChange(c.changeCm, unit);
            return (
              <Tile
                key={c.site}
                tone="accent"
                tinted={on}
                selected={on}
                value={String(lengthFromCm(c.latestCm, unit))}
                unit={unit}
                label={MEASUREMENT_LABELS[c.site]}
                caption={change}
                accessibilityLabel={`${MEASUREMENT_LABELS[c.site]} ${formatLength(c.latestCm, unit)}, ${change}`}
                onPress={() => setPicked(c.site)}
              />
            );
          })}
        </BentoGrid>
        {changes.some((c) => c.changeCm !== null) ? (
          <AppText variant="caption" style={styles.note}>
            Changes are since your first measurement of each.
          </AppText>
        ) : null}
      </Reveal>

      <Reveal index={2}>
        <SectionHeader title="Entries" />
        <Surface padded={false}>
          {rows.map((m, i) => (
            <ListRow
              key={m.id}
              title={shortDate(m.localDate)}
              subtitle={MEASUREMENT_SITES.filter((s) => m[s] != null)
                .map((s) => `${MEASUREMENT_LABELS[s]} ${formatLength(m[s]!, unit)}`)
                .join(' · ')}
              onPress={() => router.push({ pathname: '/measurements/log', params: { id: m.id } })}
              last={i === rows.length - 1}
            />
          ))}
        </Surface>
      </Reveal>
    </>
  );
}

/** One body site over time. */
function SiteChart({ rows, site, unit }: { rows: readonly BodyMeasurement[]; site: SiteChange['site']; unit: HeightUnit }) {
  const history = siteHistory(rows, site);
  const first = history[0]!;
  const last = history[history.length - 1]!;
  const name = MEASUREMENT_LABELS[site];
  return (
    <Surface hero style={styles.block}>
      <View>
        <AppText variant="h2" accessibilityRole="header">
          {name}
        </AppText>
        <AppText variant="bodySecondary" numeric>
          {history.length > 1
            ? `${formatLengthChange(last.cm - first.cm, unit)} since ${shortDate(first.localDate)}`
            : `${formatLength(last.cm, unit)} on ${shortDate(last.localDate)}. Measure again to see a change.`}
        </AppText>
      </View>
      {history.length > 1 ? (
        <LineChart
          data={history.map((h) => ({ date: h.localDate, label: shortDate(h.localDate), value: lengthFromCm(h.cm, unit) }))}
          unit={unit}
          accessibilityLabel={`${name} from ${formatLength(first.cm, unit)} to ${formatLength(last.cm, unit)} over ${history.length} measurements`}
        />
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: Space.lg },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.sm },
  summary: { borderRadius: Radius.hero, padding: Space.xl, gap: Space.xl },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  note: { marginTop: Space.md },
});
