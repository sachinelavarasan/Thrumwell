import { MEASUREMENT_SITES, type BodyMeasurement, type WeightUnit } from '@thrumwell/db';
import { weightFromKg, type DayData, type Insight, type InsightKind } from '@thrumwell/nutrition-core';
import { StyleSheet, View } from 'react-native';

import { AppText, GrowBar, IconBadge, ProgressBar, SectionHeader, Surface, type IconName } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Border, Space, type ColorToken } from '@/theme/tokens';

import { percent, weekday } from './format';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// ───────────────────────────── goal ─────────────────────────────

/** Distance covered toward the target weight, from the trend rather than one reading. */
export function GoalProgress({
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
  const losing = targetKg < startKg;
  const show = (kg: number) => weightFromKg(kg, unit);
  const done = losing ? startKg - currentKg : currentKg - startKg;
  const left = losing ? currentKg - targetKg : targetKg - currentKg;
  const reached = progress >= 1;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <IconBadge icon="flag-outline" tone="gold" />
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
    </View>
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
      <View style={styles.row}>
        <IconBadge icon="creation" tone="accent" size={40} />
        <AppText variant="h3" style={styles.flex}>
          {t.title}
        </AppText>
      </View>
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
            <AppText variant="caption" color={isToday ? 'text' : 'textSecondary'} numeric numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.weekValue}>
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
 * a half-eaten day would always look under, and so are days without a known
 * target when others have one. Null when no finished day exists.
 */
export function averageVsTarget(
  days: readonly DayData[],
  today: string,
  targetFor: (localDate: string) => number,
): { average: number; days: number; text: string } | null {
  const done = days.filter((d) => d.localDate < today && d.calories > 0);
  if (done.length === 0) return null;
  const known = done.filter((d) => targetFor(d.localDate) > 0);
  const rated = known.length > 0 ? known : done;
  const mean = (f: (d: DayData) => number) => Math.round(rated.reduce((n, d) => n + f(d), 0) / rated.length);
  const average = mean((d) => d.calories);
  const target = mean((d) => targetFor(d.localDate));
  const delta = average - target;
  const text = target <= 0 ? '' : delta === 0 ? 'Right on target' : `${fmt(Math.abs(delta))} kcal ${delta < 0 ? 'under' : 'over'} target on average`;
  return { average, days: rated.length, text };
}

// ───────────────────────────── measurements ─────────────────────────────

export interface SiteChange {
  site: (typeof MEASUREMENT_SITES)[number];
  latestCm: number;
  /** Since the first value for this site; null with a single value. */
  changeCm: number | null;
}

/** Values of one site, oldest first. `rows` newest first. */
export const siteHistory = (rows: readonly BodyMeasurement[], site: SiteChange['site']) =>
  rows.flatMap((m) => (m[site] == null ? [] : [{ localDate: m.localDate, cm: m[site] }])).reverse();

/** Latest value per site with its change since the first one. `rows` newest first. */
export function measurementChanges(rows: readonly BodyMeasurement[]): SiteChange[] {
  return MEASUREMENT_SITES.flatMap((site) => {
    const values = rows.map((r) => r[site]).filter((v): v is number => v != null);
    if (values.length === 0) return [];
    const latestCm = values[0]!;
    return [{ site, latestCm, changeCm: values.length > 1 ? latestCm - values[values.length - 1]! : null }];
  });
}

// ───────────────────────────── milestones ─────────────────────────────

export interface Milestone {
  icon: IconName;
  value: string;
  label: string;
}

/** Things the user has actually done, in the app's one warm colour; hidden until there is one. */
export function Milestones({ items }: { items: readonly Milestone[] }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  return (
    <View>
      <SectionHeader title="Milestones" />
      {items.map((m, i) => (
        <View
          key={m.label}
          accessible
          accessibilityLabel={`${m.label}: ${m.value}`}
          style={[styles.milestone, i > 0 && { borderTopWidth: Border.width, borderTopColor: colors.border }]}>
          <IconBadge icon={m.icon} tone="gold" size={40} />
          <AppText variant="bodyStrong" style={styles.flex}>
            {m.label}
          </AppText>
          <AppText variant="h2" color="gold" numeric>
            {m.value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  milestone: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: Space.sm },
  tight: { gap: Space.sm },
  week: { flexDirection: 'row' },
  weekDay: { flex: 1, alignItems: 'center', gap: Space.xs },
  weekValue: { fontSize: 11 },
  plot: { height: PLOT, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  weekBar: { width: 24, borderRadius: Space.xs + 2 },
  mark: { position: 'absolute', width: 34, height: 2, borderRadius: 1 },
});
