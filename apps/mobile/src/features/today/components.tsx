import type { ActivityDay, BodyweightEntry, DaySummary, MealType, WeightUnit } from '@thrumwell/db';
import { weightFromKg, type CalorieBalance, type WeightChange } from '@thrumwell/nutrition-core';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, NutritionRing, Surface, type IconName } from '@/components/ui';
import { MealBadge } from '@/features/food/components';
import { dateLabel, formatKcal, MEAL_LABELS } from '@/features/food/format';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, TouchTarget, type ColorToken } from '@/theme/tokens';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function greeting(hour: number): string {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// ───────────────────────────── header ─────────────────────────────

export function Avatar({ name, onPress }: { name: string; onPress: () => void }) {
  const { colors } = useTheme();
  const initial = name.trim().charAt(0).toUpperCase();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open profile"
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.avatar, { backgroundColor: colors.accentMuted, opacity: pressed ? 0.7 : 1 }]}>
      {initial ? (
        <AppText variant="h3" color="accent">
          {initial}
        </AppText>
      ) : (
        <Icon name="account" color="accent" />
      )}
    </Pressable>
  );
}

// ───────────────────────────── calories ─────────────────────────────

function BalanceStat({ label, value, hint, color }: { label: string; value: string; hint?: string; color: ColorToken }) {
  const { colors } = useTheme();
  return (
    <View style={styles.balanceStat} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <View style={styles.balanceHead}>
        <View style={[styles.dot, { backgroundColor: colors[color] }]} />
        <AppText variant="caption">{label}</AppText>
      </View>
      <AppText variant="h3" numeric>
        {value}
      </AppText>
      {hint ? (
        <AppText variant="caption" color="textTertiary">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** The day's headline: prominent calorie ring with category-coloured arithmetic beneath. */
export function CalorieOverview({ balance }: { balance: CalorieBalance }) {
  const { colors } = useTheme();
  const over = balance.remaining < 0;
  const hasTarget = balance.target > 0;
  const pct = hasTarget ? Math.round((balance.eaten / balance.target) * 100) : null;

  return (
    <Surface style={styles.hero}>
      <View style={styles.ringWrap}>
        <NutritionRing
          value={balance.eaten}
          target={balance.target}
          color={over ? 'warning' : 'calories'}
          size={212}
          stroke={12}
          accessibilityLabel={
            hasTarget
              ? `${fmt(Math.abs(balance.remaining))} kilocalories ${over ? 'over target' : 'left'}`
              : `${fmt(balance.eaten)} kilocalories eaten`
          }
          center={
            <View style={styles.ringCenter}>
              <AppText variant="hero" numeric color={over ? 'warning' : 'text'}>
                {fmt(hasTarget ? Math.abs(balance.remaining) : balance.eaten)}
              </AppText>
              <AppText variant="caption">{hasTarget ? (over ? 'kcal over' : 'kcal left') : 'kcal eaten'}</AppText>
              {pct != null ? (
                <View style={[styles.pctPill, { backgroundColor: over ? colors.warningMuted : colors.caloriesMuted }]}>
                  <AppText variant="caption" color={over ? 'warning' : 'calories'} numeric>
                    {pct}% of goal
                  </AppText>
                </View>
              ) : null}
            </View>
          }
        />
      </View>
      <View style={[styles.balanceStrip, { borderTopColor: colors.border }]}>
        <BalanceStat label="Target" value={fmt(balance.target)} color="accent" />
        <BalanceStat label="Food" value={fmt(balance.eaten)} color="calories" />
        <BalanceStat label="Exercise" value={fmt(balance.burned)} hint="estimate" color="activity" />
        <BalanceStat label="Net" value={fmt(balance.net)} hint="food − exercise" color="textTertiary" />
      </View>
      <AppText variant="caption" color="textTertiary">
        {balance.tdeeKcal ? `Estimated TDEE ${fmt(balance.tdeeKcal)} kcal. ` : ''}
        Your target already includes your activity level, so exercise isn&apos;t added back to it.
      </AppText>
    </Surface>
  );
}

// ───────────────────────────── meals ─────────────────────────────

export function MealsSummary({ day, onOpen, onAdd }: { day: DaySummary; onOpen: () => void; onAdd: (meal: MealType) => void }) {
  const { colors } = useTheme();
  return (
    <Surface padded={false}>
      {day.meals.map((m, i) => {
        const items = m.logs.flatMap((l) => l.items);
        const label = MEAL_LABELS[m.mealType];
        return (
          <View
            key={m.mealType}
            style={[
              styles.mealRow,
              i < day.meals.length - 1 && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
            ]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label}${items.length ? `, ${formatKcal(m.totals.calories)}` : ', nothing logged'}`}
              onPress={onOpen}
              style={({ pressed }) => [styles.mealMain, pressed && { opacity: 0.6 }]}>
              <MealBadge mealType={m.mealType} size={32} />
              <View style={styles.flex}>
                <AppText variant="bodyStrong">{label}</AppText>
                <AppText variant="bodySecondary" color={items.length ? 'textSecondary' : 'textTertiary'} numberOfLines={1}>
                  {items.length ? items.map((it) => it.name).join(', ') : 'Nothing logged'}
                </AppText>
              </View>
              {items.length ? (
                <AppText variant="bodyStrong" numeric>
                  {fmt(m.totals.calories)}
                  <AppText variant="caption"> kcal</AppText>
                </AppText>
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Log food for ${label.toLowerCase()}`}
              hitSlop={8}
              onPress={() => onAdd(m.mealType)}
              style={({ pressed }) => [styles.mealAdd, { backgroundColor: pressed ? colors.accentMuted : colors.surfaceMuted }]}>
              <Icon name="plus" size={18} color="accent" />
            </Pressable>
          </View>
        );
      })}
    </Surface>
  );
}

// ───────────────────────────── activity ─────────────────────────────

function Stat({ icon, label, value, color }: { icon: IconName; label: string; value: string; color: ColorToken }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.balanceHead}>
        <Icon name={icon} size={14} color={color} />
        <AppText variant="caption">{label}</AppText>
      </View>
      <AppText variant="metric" numeric>
        {value}
      </AppText>
    </View>
  );
}

export interface WeekActivityDay extends ActivityDay {
  localDate: string;
}

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

/**
 * Compact 7-day activity overview for Today: slim vertical bars driven by
 * real workout minutes (or steps if no workouts) so the dashboard stays calm.
 * A workout logged without a duration shows as a dot, never an invented bar.
 */
function WeeklyActivityStrip({ days, today }: { days: readonly WeekActivityDay[]; today: string }) {
  const { colors } = useTheme();
  const useMinutes = days.some((d) => d.workoutMinutes > 0 || d.workouts > 0);
  const metric = (d: WeekActivityDay) => (useMinutes ? d.workoutMinutes : d.steps ?? 0);
  const max = Math.max(1, ...days.map(metric));
  const activeDays = days.filter((d) => d.workouts > 0 || d.workoutMinutes > 0 || (d.steps ?? 0) >= 5000).length;
  const totalMin = days.reduce((s, d) => s + d.workoutMinutes, 0);

  return (
    <View
      style={[styles.weekStrip, { borderTopColor: colors.border }]}
      accessible
      accessibilityLabel={`This week: ${activeDays} active days, ${fmt(totalMin)} workout minutes`}>
      <View style={styles.weekStripHead}>
        <AppText variant="caption" color="textSecondary">
          This week
        </AppText>
        <AppText variant="caption" color="textTertiary" numeric>
          {activeDays} active {activeDays === 1 ? 'day' : 'days'}
          {totalMin > 0 ? ` · ${fmt(totalMin)} min` : ''}
        </AppText>
      </View>
      <View style={styles.weekBars}>
        {days.map((d) => {
          const val = metric(d);
          const isFuture = d.localDate > today;
          const isToday = d.localDate === today;
          const weekdayIdx = new Date(`${d.localDate}T12:00:00`).getDay();
          const untimed = useMinutes && val === 0 && d.workouts > 0 && !isFuture;
          const barH = isFuture || val === 0 ? 4 : Math.max(8, Math.round((val / max) * 28));
          const active = isToday ? colors.coral : colors.activity;
          const barColor = isFuture || val === 0 ? colors.surfaceMuted : active;

          return (
            <View key={d.localDate} style={styles.weekBarCol}>
              <View style={styles.weekBarTrack}>
                {untimed ? <View style={[styles.weekDot, { backgroundColor: active }]} /> : null}
                <View style={[styles.weekBarFill, { height: barH, backgroundColor: barColor, opacity: isFuture ? 0.35 : 1 }]} />
              </View>
              <AppText variant="caption" color={isToday ? 'coral' : 'textTertiary'} style={styles.weekDayLabel}>
                {WEEKDAY_SHORT[weekdayIdx]}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function ActivitySummary({
  activity,
  weekDays,
  today,
}: {
  activity: ActivityDay;
  weekDays?: readonly WeekActivityDay[];
  today?: string;
}) {
  return (
    <Surface style={styles.block}>
      <View style={styles.stats}>
        <Stat icon="shoe-print" label="Steps" value={activity.steps == null ? '—' : fmt(activity.steps)} color="activity" />
        {activity.distanceKm != null ? (
          <Stat
            icon="map-marker-distance"
            label="Distance"
            value={`${Math.round(activity.distanceKm * 10) / 10} km`}
            color="distance"
          />
        ) : (
          <Stat icon="timer-outline" label="Workout min" value={fmt(activity.workoutMinutes)} color="activity" />
        )}
        <Stat icon="fire" label="Burned kcal" value={fmt(activity.burnedKcal)} color="calories" />
      </View>
      <AppText variant="caption" color="textTertiary">
        {activity.workouts === 0
          ? `No workouts logged.${activity.activeKcal != null ? ` Health Connect active energy: ${fmt(activity.activeKcal)} kcal (not added to your budget).` : ''}`
          : `${activity.workouts === 1 ? '1 workout' : `${activity.workouts} workouts`} · ${fmt(activity.workoutMinutes)} min. Burned calories are estimates.`}
      </AppText>
      {weekDays && weekDays.length > 0 && today ? <WeeklyActivityStrip days={weekDays} today={today} /> : null}
    </Surface>
  );
}

// ───────────────────────────── weight ─────────────────────────────

export function WeightSummary({
  latest,
  trend,
  unit,
  onLog,
}: {
  latest: BodyweightEntry | null;
  trend: WeightChange | null;
  unit: WeightUnit;
  onLog: () => void;
}) {
  const change = trend ? weightFromKg(Math.abs(trend.changeKg), unit) : 0;
  const direction =
    !trend || trend.changeKg === 0 ? 'No change' : trend.changeKg < 0 ? `Down ${change} ${unit}` : `Up ${change} ${unit}`;
  return (
    <View style={styles.weightRow}>
      {latest ? (
        <View style={styles.flex}>
          <View
            accessible
            accessibilityLabel={`Latest weight ${weightFromKg(latest.weightKg, unit)} ${unit}`}
            style={styles.valueRow}>
            <AppText variant="display" numeric>
              {weightFromKg(latest.weightKg, unit)}
            </AppText>
            <AppText variant="bodySecondary">{unit}</AppText>
          </View>
          <AppText variant="caption" color={trend ? 'text' : 'textTertiary'}>
            {trend
              ? `${direction} over ${trend.spanDays === 1 ? '1 day' : `${trend.spanDays} days`}`
              : 'Log another weigh-in to see your trend.'}
          </AppText>
          <AppText variant="caption" color="textTertiary">
            Latest · {dateLabel(latest.localDate)}
          </AppText>
        </View>
      ) : (
        <AppText variant="bodySecondary" style={styles.flex}>
          No weigh-ins yet.
        </AppText>
      )}
      <Button label="Log weight" variant="secondary" icon="scale-bathroom" onPress={onLog} />
    </View>
  );
}

// ───────────────────────────── quick actions ─────────────────────────────

export interface QuickAction {
  label: string;
  icon: IconName;
  onPress?: () => void;
  /** Shown when the action isn't available yet. */
  unavailable?: string;
}

export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.actions}>
      {actions.map((a) => {
        const disabled = !a.onPress;
        return (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityHint={a.unavailable}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={a.onPress}
            style={({ pressed }) => [
              styles.action,
              { opacity: disabled ? 0.5 : pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] },
            ]}>
            <View style={[styles.actionIcon, { backgroundColor: colors.surface }]}>
              <Icon name={a.icon} size={22} color={disabled ? 'textTertiary' : 'accent'} />
            </View>
            <AppText variant="caption" color="textSecondary" align="center" numberOfLines={1}>
              {a.label}
            </AppText>
            {a.unavailable ? (
              <AppText variant="caption" color="textTertiary" align="center">
                Soon
              </AppText>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: Space.md },
  avatar: {
    width: TouchTarget - 4,
    height: TouchTarget - 4,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { gap: Space.xl, paddingVertical: Space.xxl },
  ringWrap: { alignItems: 'center' },
  ringCenter: { alignItems: 'center', gap: 2 },
  pctPill: {
    marginTop: Space.xs,
    paddingHorizontal: Space.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  balanceStrip: { flexDirection: 'row', gap: Space.sm, paddingTop: Space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  balanceStat: { flex: 1, gap: 2 },
  balanceHead: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingLeft: Space.lg, paddingRight: Space.md },
  mealMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingVertical: Space.md,
    minHeight: TouchTarget + 12,
  },
  mealAdd: { width: 36, height: 36, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: Space.lg },
  stat: { flex: 1, gap: Space.xs },
  weekStrip: {
    paddingTop: Space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Space.sm,
  },
  weekStripHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weekBars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: Space.xs },
  weekBarCol: { flex: 1, alignItems: 'center', gap: 4 },
  weekBarTrack: { height: 28, justifyContent: 'flex-end', alignItems: 'center', width: '100%' },
  weekBarFill: { width: 12, borderRadius: 4 },
  weekDot: { width: 6, height: 6, borderRadius: 3, marginBottom: 3 },
  weekDayLabel: { fontSize: 10, lineHeight: 12 },
  weightRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: Space.sm },
  action: { flex: 1, alignItems: 'center', gap: Space.sm, minHeight: TouchTarget },
  actionIcon: { width: 56, height: 56, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center' },
});
