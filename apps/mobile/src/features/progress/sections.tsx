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
  FeatureCard,
  ErrorState,
  Icon,
  ListRow,
  LoadingState,
  PressableScale,
  ProgressBar,
  Reveal,
  SectionHeader,
  SegmentedControl,
  StatRow,
  Tile,
} from '@/components/ui';
import { shiftDate } from '@/features/food/format';
import { useLoggingStreak } from '@/features/food/queries';
import { targetNotes, useDayGoals } from '@/features/goals/day-targets';
import { useTargetHistory } from '@/features/profile/queries';
import { useActivityRange } from '@/features/today/queries';
import { Space } from '@/theme/tokens';

import { targetsOf } from './components';
import {
  BMI_LABELS,
  compareWeeks,
  formatBodyWeight,
  formatChange,
  formatLength,
  formatLengthChange,
  MEASUREMENT_LABELS,
  percent,
  shortDate,
} from './format';
import {
  averageVsTarget,
  InsightCard,
  measurementChanges,
  Milestones,
  siteHistory,
  WeekTargetChart,
  type Milestone,
  type SiteChange,
} from './overview';
import { LastWeekReview } from './week-review';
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

/** Distance covered to the target weight, on the dark card; nothing when no goal weight is set. */
function WeightGoal({ goal, currentKg, unit }: { goal: Goal | null; currentKg: number; unit: WeightUnit }) {
  if (goal?.startWeightKg == null || goal.targetWeightKg == null) return null;
  const progress = goalProgress({ startKg: goal.startWeightKg, currentKg, targetKg: goal.targetWeightKg });
  if (progress == null) return null;
  const left = Math.abs(currentKg - goal.targetWeightKg);
  const target = formatBodyWeight(goal.targetWeightKg, unit);
  return (
    <View style={styles.goal}>
      <ProgressBar
        value={progress}
        target={1}
        color="lime"
        track="featureLine"
        height={8}
        accessibilityLabel={`Goal ${percent(progress)} complete`}
      />
      <View style={styles.goalText}>
        <AppText variant="bodySecondary" color="onFeatureMuted" numeric style={styles.flex}>
          {progress >= 1 ? `Goal reached: ${target}` : `${formatBodyWeight(left, unit)} to your ${target} goal`}
        </AppText>
        <AppText variant="label" color="lime" numeric>
          {percent(progress)}
        </AppText>
      </View>
    </View>
  );
}

/** What the scale says once day-to-day swings are smoothed out, and how far there is to go. The one dark card of the screen. */
function WeightCard({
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
  /** Opens the Weight section; left out when already there. */
  onPress?: () => void;
}) {
  const latest = points[points.length - 1]!;
  const month = changeOver(points, today, 30);
  const week = changeOver(points, today, 7);
  const change =
    month !== null
      ? `${formatChange(month, unit)} in 30 days`
      : week !== null
        ? `${formatChange(week, unit)} in 7 days`
        : 'Keep logging to see a change';
  const figure = (
    <>
      <View style={styles.flex}>
        <AppText variant="h3" color="onFeature">
          Trend weight
        </AppText>
        <View style={styles.valueRow}>
          <AnimatedNumber
            variant="hero"
            color="onFeature"
            value={weightFromKg(latest.trendKg, unit)}
            format={(n) => String(Math.round(n * 10) / 10)}
          />
          <AppText variant="metric" color="lime">
            {unit}
          </AppText>
        </View>
        <AppText variant="bodySecondary" color="onFeatureMuted" numeric>
          {change}
        </AppText>
      </View>
      {onPress ? <Icon name="chevron-right" size={22} color="onFeatureMuted" /> : null}
    </>
  );
  return (
    <FeatureCard>
      {onPress ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Trend weight ${formatBodyWeight(latest.trendKg, unit)}, ${change}`}
          accessibilityHint="Opens your weight chart"
          onPress={onPress}
          style={styles.figure}>
          {figure}
        </PressableScale>
      ) : (
        <View style={styles.figure} accessible accessibilityLabel={`Trend: ${formatBodyWeight(latest.trendKg, unit)}`}>
          {figure}
        </View>
      )}
      <WeightGoal goal={goal} currentKg={latest.trendKg} unit={unit} />
    </FeatureCard>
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
  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i)), [weekStart]);
  const activity = useActivityRange(weekDates).data;
  // Today is still going, so it would pull the average down.
  const walked = (activity ?? []).filter((d) => d.localDate < today && d.steps != null);
  const averageSteps = walked.length > 0 ? Math.round(walked.reduce((n, d) => n + d.steps!, 0) / walked.length) : null;
  const workouts = useWorkoutMilestones();
  const goals = useDayGoals();
  const history = useTargetHistory().data;

  if (isError || week.isError || lastWeek.isError) return <ErrorState {...FAILED} />;
  if (!points || !entries || !week.data || !lastWeek.data || goals === undefined || !history) return <LoadingState />;

  const unit = settings.weightUnit;
  const targetsFor = (localDate: string) => targetsOf(goals?.(localDate)?.goal);
  const s = summarizePeriod({ from: weekStart, to: weekEnd, today, days: week.data, targetsFor, weighIns: entries });
  const vsLastWeek = compareWeeks(
    s,
    summarizePeriod({ from: shiftDate(weekStart, -7), to: shiftDate(weekStart, -1), today, days: lastWeek.data, targetsFor }),
  );
  const dayTarget = (localDate: string) => targetsFor(localDate)?.calories ?? 0;
  const vsTarget = averageVsTarget(week.data, today, dayTarget);
  const weekNotes = [
    goal ? 'Dark lines mark each day’s target.' : '',
    vsTarget?.text || averageSteps !== null ? 'Average steps and the comparison with your target leave out today.' : '',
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
        {points.length > 0 ? (
          <WeightCard points={points} today={today} unit={unit} goal={goal} onPress={onWeight} />
        ) : (
          <EmptyWeight />
        )}
      </Reveal>

      <Reveal index={1}>
        <SectionHeader title="This week" actionLabel="Full report" onAction={() => router.push('/reports/week')} />
        <View style={styles.block}>
          <BentoGrid>
            <Tile label="Weight change" icon="scale-bathroom" value={s.weight ? formatChange(s.weight.changeKg, unit) : '—'} />
            <Tile
              label="Average steps"
              icon="shoe-print"
              value={averageSteps === null ? '—' : averageSteps.toLocaleString('en-US')}
            />
            <Tile
              label="Average eaten"
              icon="fire"
              value={s.average ? s.average.calories.toLocaleString('en-US') : '—'}
              unit={s.average ? 'kcal' : undefined}
              caption={s.daysWithTarget > 0 ? `${s.daysOnTarget} of ${s.daysWithTarget} days on target` : undefined}
            />
            <Tile label="Days logged" icon="calendar-check-outline" value={`${s.daysLogged}/${s.daysElapsed}`} />
          </BentoGrid>
          {s.daysLogged > 0 ? (
            <View style={styles.chart}>
              {vsTarget?.text ? (
                <AppText variant="h3" numeric>
                  {vsTarget.text}
                </AppText>
              ) : null}
              <WeekTargetChart days={week.data} today={today} targetFor={dayTarget} />
              {weekNotes.length > 0 ? <AppText variant="caption">{weekNotes.join(' ')}</AppText> : null}
            </View>
          ) : null}
        </View>
      </Reveal>

      <LastWeekReview weekStart={weekStart} unit={unit} />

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
        <ListRow
          flush
          icon="calendar-today"
          iconColor="accent"
          title="Daily report"
          onPress={() => router.push('/reports/day')}
        />
        <ListRow
          flush
          icon="calendar-week"
          iconColor="accent"
          title="Weekly report"
          onPress={() => router.push('/reports/week')}
        />
        <ListRow
          flush
          icon="calendar-month"
          iconColor="accent"
          title="Monthly report"
          onPress={() => router.push('/reports/month')}
        />
        <ListRow
          flush
          icon="calendar-range"
          iconColor="accent"
          title="Custom report"
          onPress={() => router.push('/reports/custom')}
          last
        />
      </Reveal>
    </>
  );
}

const EmptyWeight = () => (
  <EmptyState
    icon="scale-bathroom"
    title="No weigh-ins yet"
    message="Log one to start your trend."
    actionLabel="Log your first weight"
    onAction={() => router.push('/weight/log')}
  />
);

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
        <WeightCard points={points} today={today} unit={unit} goal={goal} />
      </Reveal>

      <Reveal index={1}>
        <View style={styles.block}>
          <SegmentedControl
            accessibilityLabel="Weight chart range"
            value={windowDays}
            options={WINDOW_OPTIONS}
            onChange={setWindowDays}
          />
          <View style={styles.chartTop}>
            <AppText variant="h2" accessibilityRole="header">
              Weight trend
            </AppText>
            {targetKg !== null && chart.length > 1 ? (
              <AppText variant="label" color="gold" numeric>
                {`– – Goal: ${formatBodyWeight(targetKg, unit)} `}
              </AppText>
            ) : null}
          </View>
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
              </AppText>
            </>
          ) : (
            <AppText variant="bodySecondary">
              {chart.length === 1
                ? `Only 1 weigh-in in ${range}. Log another${windowDays ? ' or pick a wider range' : ''} to see your trend.`
                : `No weigh-ins in ${range}.`}
            </AppText>
          )}
        </View>
      </Reveal>

      <Reveal index={2}>
        <StatRow
          items={[
            { label: '7-day change', value: week === null ? '—' : formatChange(week, unit) },
            { label: '30-day change', value: month === null ? '—' : formatChange(month, unit) },
            { label: bmiValue ? BMI_LABELS[bmiCategory(bmiValue)] : 'BMI', value: bmiValue ? `BMI ${bmiValue}` : '—' },
          ]}
        />
      </Reveal>

      <Reveal index={3}>
        <SectionHeader title="Recent weigh-ins" actionLabel="See all" onAction={() => router.push('/weight/history')} />
        {recent.map((p, i) => (
          <ListRow
            flush
            key={p.id}
            title={formatBodyWeight(p.weightKg, unit)}
            subtitle={shortDate(p.date)}
            onPress={() => router.push({ pathname: '/weight/log', params: { id: p.id } })}
            last={i === recent.length - 1}
          />
        ))}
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
        icon="ruler"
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
                icon="ruler"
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
        {rows.map((m, i) => (
          <ListRow
            flush
            key={m.id}
            title={shortDate(m.localDate)}
            subtitle={MEASUREMENT_SITES.filter((s) => m[s] != null)
              .map((s) => `${MEASUREMENT_LABELS[s]} ${formatLength(m[s]!, unit)}`)
              .join(' · ')}
            onPress={() => router.push({ pathname: '/measurements/log', params: { id: m.id } })}
            last={i === rows.length - 1}
          />
        ))}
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
    <View style={styles.block}>
      <View>
        <AppText variant="h2" accessibilityRole="header">
          {name} trend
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
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: Space.lg },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.sm },
  figure: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  goal: { gap: Space.sm },
  goalText: { flexDirection: 'row', alignItems: 'baseline', gap: Space.md },
  chartTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: Space.sm },
  chart: { gap: Space.lg, marginTop: Space.sm },
  note: { marginTop: Space.md },
});
