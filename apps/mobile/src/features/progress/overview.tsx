import { MEASUREMENT_SITES, type BodyMeasurement, type HeightUnit, type WeightUnit } from '@thrumwell/db';
import { weightFromKg, type DayData, type Insight, type InsightKind } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, GrowBar, Icon, ListRow, ProgressBar, SectionHeader, Surface, type IconName } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken } from '@/theme/tokens';

import { formatLength, formatLengthChange, MEASUREMENT_LABELS, percent, shortDate, weekday } from './format';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// ───────────────────────────── goal ─────────────────────────────

/** Distance covered toward the target weight, from the trend rather than one reading. */
export function GoalCard({
  startKg,
  currentKg,
  targetKg,
  progress,
  unit,
}: {
  startKg: number;
  currentKg: number;
  targetKg: number;
  /** 0–1. */
  progress: number;
  unit: WeightUnit;
}) {
  const { colors } = useTheme();
  const losing = targetKg < startKg;
  const show = (kg: number) => weightFromKg(kg, unit);
  const done = losing ? startKg - currentKg : currentKg - startKg;
  const left = losing ? currentKg - targetKg : targetKg - currentKg;
  const reached = progress >= 1;
  return (
    <Surface style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.badge, { backgroundColor: colors.goldMuted }]}>
          <Icon name="flag-outline" color="gold" />
        </View>
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numeric>
            {reached
              ? 'Goal reached'
              : `${show(Math.max(0, done))} of ${show(Math.abs(targetKg - startKg))} ${unit} ${losing ? 'lost' : 'gained'}`}
          </AppText>
          <AppText variant="bodySecondary" numeric>
            {reached
              ? `Your goal was ${show(targetKg)} ${unit}`
              : `${show(left)} ${unit} to your ${show(targetKg)} ${unit} goal`}
          </AppText>
        </View>
        <AppText variant="h2" numeric>
          {percent(progress)}
        </AppText>
      </View>
      <View style={styles.tight}>
        <ProgressBar value={progress} target={1} color="gold" height={8} accessibilityLabel={`Goal ${percent(progress)} complete`} />
        <View style={styles.between}>
          <AppText variant="caption" numeric>
            {show(startKg)} {unit}
          </AppText>
          <AppText variant="caption" numeric>
            {show(targetKg)} {unit}
          </AppText>
        </View>
      </View>
    </Surface>
  );
}

// ───────────────────────────── insight ─────────────────────────────

const INSIGHT: Record<InsightKind, { title: string; a: string; b: string; unit: string; color: ColorToken }> = {
  protein_rest: { title: 'Protein is lower on rest days', a: 'Rest days', b: 'Workout days', unit: 'g', color: 'protein' },
  protein_workout: { title: 'Protein is lower on workout days', a: 'Workout days', b: 'Rest days', unit: 'g', color: 'protein' },
  calories_weekend: { title: 'You eat more at weekends', a: 'Weekends', b: 'Weekdays', unit: 'kcal', color: 'calories' },
  calories_weekday: { title: 'You eat more on weekdays', a: 'Weekdays', b: 'Weekends', unit: 'kcal', color: 'calories' },
  protein_low: { title: 'Protein is below your target', a: 'Your average', b: 'Your target', unit: 'g', color: 'protein' },
};

export function InsightCard({ insight, proteinTargetG }: { insight: Insight; proteinTargetG: number | null }) {
  const t = INSIGHT[insight.kind];
  const max = Math.max(insight.a.value, insight.b.value);
  const comparesDays = insight.kind !== 'protein_low';
  const sides = [
    { label: t.a, ...insight.a, showDays: true },
    { label: t.b, ...insight.b, showDays: comparesDays },
  ];
  return (
    <Surface style={styles.card}>
      <AppText variant="h2">{t.title}</AppText>
      {sides.map((s) => (
        <View key={s.label} style={styles.tight}>
          <View style={styles.between}>
            <AppText variant="bodySecondary">
              {s.label}
              {s.showDays ? ` · ${s.days} days` : ''}
            </AppText>
            <AppText variant="bodyStrong" numeric>
              {fmt(s.value)} {t.unit}
            </AppText>
          </View>
          <ProgressBar value={s.value} target={max} color={t.color} height={10} accessibilityLabel={`${s.label} ${fmt(s.value)} ${t.unit}`} />
        </View>
      ))}
      <AppText variant="bodySecondary">
        Daily averages from days you logged in the last 4 weeks.
        {comparesDays && t.color === 'protein' && proteinTargetG ? ` Your target is ${proteinTargetG} g every day.` : ''}
      </AppText>
    </Surface>
  );
}

// ───────────────────────────── week vs target ─────────────────────────────

const PLOT = 112;

/** Seven days of calories, each with a mark at that day's own target. */
export function WeekTargetChart({
  days,
  today,
  targetFor,
}: {
  days: readonly DayData[];
  today: string;
  /** 0 when there is no target. */
  targetFor: (localDate: string) => number;
}) {
  const { colors } = useTheme();
  const max = Math.max(1, ...days.map((d) => Math.max(d.calories, targetFor(d.localDate)))) * 1.05;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Calories this week: ${days
        .filter((d) => d.localDate <= today)
        .map((d) => `${weekday(d.localDate)} ${d.calories}${targetFor(d.localDate) > 0 ? ` of ${targetFor(d.localDate)}` : ''}`)
        .join(', ')}`}
      style={styles.week}>
      {days.map((d) => {
        const target = targetFor(d.localDate);
        const isToday = d.localDate === today;
        return (
          <View key={d.localDate} style={styles.weekDay}>
            <AppText variant="caption" color={isToday ? 'text' : 'textSecondary'} numeric numberOfLines={1} style={styles.weekValue}>
              {d.calories > 0 ? fmt(d.calories) : ' '}
            </AppText>
            <View style={styles.plot}>
              <GrowBar
                size={d.calories > 0 ? Math.max(4, (d.calories / max) * PLOT) : 4}
                style={[styles.weekBar, { backgroundColor: d.calories > 0 ? colors.calories : colors.surfaceMuted }]}
              />
              {target > 0 ? (
                <View
                  style={[
                    styles.mark,
                    { bottom: (target / max) * PLOT - 1, backgroundColor: colors.text, opacity: d.localDate > today ? 0.3 : 1 },
                  ]}
                />
              ) : null}
            </View>
            <AppText variant="caption" color={isToday ? 'text' : 'textTertiary'}>
              {weekday(d.localDate).slice(0, 2)}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

/**
 * "15 kcal a day under target" over finished, logged days. Today is left out:
 * a half-eaten day would always look under. Null when no such day exists.
 */
export function averageVsTarget(
  days: readonly DayData[],
  today: string,
  targetFor: (localDate: string) => number,
): { average: number; days: number; text: string } | null {
  const done = days.filter((d) => d.localDate < today && d.calories > 0);
  if (done.length === 0) return null;
  const mean = (f: (d: DayData) => number) => Math.round(done.reduce((n, d) => n + f(d), 0) / done.length);
  const average = mean((d) => d.calories);
  const target = mean((d) => targetFor(d.localDate));
  const delta = average - target;
  const text = target <= 0 ? '' : delta === 0 ? 'Right on target' : `${fmt(Math.abs(delta))} kcal ${delta < 0 ? 'under' : 'over'} target on average`;
  return { average, days: done.length, text };
}

// ───────────────────────────── measurements ─────────────────────────────

export interface SiteChange {
  site: (typeof MEASUREMENT_SITES)[number];
  latestCm: number;
  /** Since the first value for this site; null with a single value. */
  changeCm: number | null;
}

/** Latest value per site with its change since the first one. `rows` newest first. */
export function measurementChanges(rows: readonly BodyMeasurement[]): SiteChange[] {
  return MEASUREMENT_SITES.flatMap((site) => {
    const values = rows.map((r) => r[site]).filter((v): v is number => v != null);
    if (values.length === 0) return [];
    const latestCm = values[0]!;
    return [{ site, latestCm, changeCm: values.length > 1 ? latestCm - values[values.length - 1]! : null }];
  });
}

export function MeasurementsSection({ rows, unit }: { rows: readonly BodyMeasurement[]; unit: HeightUnit }) {
  const changes = measurementChanges(rows);
  const last = rows[0];
  return (
    <View>
      <SectionHeader title="Measurements" actionLabel="Log measurements" onAction={() => router.push('/measurements/log')} />
      {changes.length === 0 || !last ? (
        <AppText variant="bodySecondary">Track waist, hip, chest, arm and thigh — useful when the scale is slow.</AppText>
      ) : (
        <View style={styles.caption}>
          <Surface padded={false}>
            {changes.map((c) => (
              <ListRow
                key={c.site}
                title={MEASUREMENT_LABELS[c.site]}
                trailing={
                  <View style={styles.measure}>
                    <AppText variant="bodyStrong" numeric>
                      {formatLength(c.latestCm, unit)}
                    </AppText>
                    <AppText variant="bodySecondary" numeric style={styles.change}>
                      {c.changeCm === null ? '—' : formatLengthChange(c.changeCm, unit)}
                    </AppText>
                  </View>
                }
              />
            ))}
            <ListRow title="All measurements" onPress={() => router.push('/measurements')} last />
          </Surface>
          <AppText variant="caption">
            Last measured {shortDate(last.localDate)}.{changes.some((c) => c.changeCm !== null) ? ' Changes are since your first measurement of each.' : ''}
          </AppText>
        </View>
      )}
    </View>
  );
}

// ───────────────────────────── milestones ─────────────────────────────

export interface Milestone {
  icon: IconName;
  value: string;
  label: string;
}

/** Things the user has actually done; hidden until there is one. */
export function Milestones({ items }: { items: readonly Milestone[] }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  return (
    <View>
      <SectionHeader title="Milestones" />
      <View style={styles.milestones}>
        {items.map((m) => (
          <View key={m.label} style={styles.milestone} accessible accessibilityLabel={`${m.label}: ${m.value}`}>
            <View style={[styles.badge, { backgroundColor: colors.goldMuted }]}>
              <Icon name={m.icon} color="gold" />
            </View>
            <AppText variant="bodyStrong" numeric>
              {m.value}
            </AppText>
            <AppText variant="caption">{m.label}</AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Space.sm },
  tight: { gap: Space.sm },
  caption: { gap: Space.md },
  badge: { width: 44, height: 44, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  week: { flexDirection: 'row' },
  weekDay: { flex: 1, alignItems: 'center', gap: Space.xs },
  weekValue: { fontSize: 11 },
  plot: { height: PLOT, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  weekBar: { width: 24, borderRadius: Space.xs + 2 },
  mark: { position: 'absolute', width: 34, height: 2, borderRadius: 1 },
  measure: { flexDirection: 'row', alignItems: 'baseline' },
  change: { width: 88, textAlign: 'right' },
  milestones: { flexDirection: 'row', gap: Space.md },
  milestone: { flex: 1, gap: Space.xs },
});
