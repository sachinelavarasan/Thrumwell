import type { Goal } from '@thrumwell/db';
import type { MacroAverages, PeriodSummary, Targets } from '@thrumwell/nutrition-core';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { DonutChart } from '@/components/charts/charts';
import { AppText, Icon, MacroProgress, type IconName } from '@/components/ui';
import type { ColorToken } from '@/theme/tokens';
import { Space } from '@/theme/tokens';

export const targetsOf = (g: Goal | null | undefined): Targets | null =>
  g
    ? {
        calories: g.calorieTarget,
        proteinG: g.proteinTargetG,
        carbsG: g.carbsTargetG,
        fatG: g.fatTargetG,
        fiberG: g.fiberTargetG,
      }
    : null;

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** A row of 2–3 compact figures. */
export function Stats({ items }: { items: readonly { label: string; value: string; icon?: IconName; color?: ColorToken }[] }) {
  return (
    <View style={styles.stats}>
      {items.map((s) => (
        <View key={s.label} style={styles.stat} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
          <View style={styles.statHead}>
            {s.icon ? <Icon name={s.icon} size={14} color={s.color ?? 'textSecondary'} /> : null}
            <AppText variant="caption" numberOfLines={1}>
              {s.label}
            </AppText>
          </View>
          <AppText variant="h2" numeric numberOfLines={1} adjustsFontSizeToFit>
            {s.value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** An open section: heading + optional action, content grouped by spacing (no panel). */
export function Card({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Average intake vs targets (or plain values without a goal). */
export function NutritionAverages({ average, targets }: { average: MacroAverages; targets: Targets | null }) {
  const rows: { label: string; key: keyof MacroAverages; unit: string; color: ColorToken }[] = [
    { label: 'Calories', key: 'calories', unit: 'kcal', color: 'calories' },
    { label: 'Protein', key: 'proteinG', unit: 'g', color: 'protein' },
    { label: 'Carbs', key: 'carbsG', unit: 'g', color: 'carbs' },
    { label: 'Fat', key: 'fatG', unit: 'g', color: 'fat' },
    { label: 'Fiber', key: 'fiberG', unit: 'g', color: 'fiber' },
  ];
  return (
    <View style={styles.list}>
      {rows.map((r) => (
        <MacroProgress
          key={r.key}
          label={r.label}
          value={Math.round(average[r.key])}
          target={targets ? targets[r.key] : 0}
          unit={r.unit}
          color={r.color}
        />
      ))}
    </View>
  );
}

export function MacroSplit({ split }: { split: PeriodSummary['macroSplit'] }) {
  if (!split) return null;
  return (
    <DonutChart
      slices={[
        { label: 'Protein', value: split.protein, color: 'protein' },
        { label: 'Carbs', value: split.carbs, color: 'carbs' },
        { label: 'Fat', value: split.fat, color: 'fat' },
      ]}
      accessibilityLabel={`Calories by macro: protein ${Math.round(split.protein * 100)}%, carbs ${Math.round(split.carbs * 100)}%, fat ${Math.round(split.fat * 100)}%`}
    />
  );
}

export function ActivityStats({ summary }: { summary: PeriodSummary }) {
  return (
    <Stats
      items={[
        { label: 'Workouts', value: String(summary.workouts), icon: 'dumbbell', color: 'activity' },
        { label: 'Minutes', value: fmt(summary.workoutMinutes), icon: 'timer-outline', color: 'activity' },
        { label: 'Burned (est.)', value: `${fmt(summary.totalBurnedKcal)}`, icon: 'fire', color: 'calories' },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stats: { flexDirection: 'row', gap: Space.lg },
  stat: { flex: 1, gap: Space.xs },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  card: { gap: Space.lg },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  list: { gap: Space.md },
});
