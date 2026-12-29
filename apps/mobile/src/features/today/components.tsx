import type { BodyweightEntry, DaySummary, Goal, LoggingStreak, MealType, WeightUnit, WorkoutSummary } from '@thrumwell/db';
import { weightFromKg, type CalorieBalance, type DayKind, type Macros, type WeightChange } from '@thrumwell/nutrition-core';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import {
  AnimatedNumber,
  AppText,
  Button,
  FadeFill,
  Icon,
  IconButton,
  NutritionRing,
  PressableScale,
  ProgressBar,
  Surface,
  type IconName,
} from '@/components/ui';
import { MealBadge } from '@/features/food/components';
import { mealTime } from '@/features/food/diary';
import { dateLabel, formatKcal, MEAL_LABELS } from '@/features/food/format';
import { layoutRoute } from '@/features/tracking/route-geometry';
import { isTrackedWorkout, workoutSubtitle, workoutTitle } from '@/features/workouts/format';
import { useWorkoutRoute } from '@/features/workouts/queries';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, TouchTarget, type ColorToken } from '@/theme/tokens';

import type { MealSuggestion } from './suggestions';
import { formatLitres, GLASS_ML, waterGlasses } from './water';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const noon = (d: string) => new Date(`${d}T12:00:00`);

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

/** Quiet encouragement from two days on; a broken streak is never pointed out. */
export function StreakChip({ streak }: { streak: LoggingStreak }) {
  const { colors } = useTheme();
  if (streak.days < 2) return null;
  const note = streak.loggedToday ? 'Today is counted.' : 'Log a meal to add today.';
  return (
    <View
      style={[styles.chip, { backgroundColor: colors.goldMuted }]}
      accessible
      accessibilityLabel={`${streak.days}-day logging streak. ${note}`}>
      <Icon name="fire" size={16} color="gold" />
      <AppText variant="caption" color="gold">
        {streak.days}-day logging streak
      </AppText>
    </View>
  );
}

// ───────────────────────────── week strip ─────────────────────────────

/**
 * Seven days in a row, ending today unless an older day is open. Tap a day to open it; the arrows step one
 * day at a time, so any older day is still reachable. A dot marks food logged.
 */
export function WeekStrip({
  dates,
  selected,
  today,
  logged,
  onSelect,
  onPrevious,
  onNext,
}: {
  dates: readonly string[];
  selected: string;
  today: string;
  logged: ReadonlySet<string>;
  onSelect: (date: string) => void;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const { colors } = useTheme();
  const canGoNext = selected < today;
  return (
    <View style={styles.week}>
      <IconButton icon="chevron-left" label="Previous day" onPress={onPrevious} color="textSecondary" />
      <View style={styles.weekDays}>
        {dates.map((d) => {
          const isSelected = d === selected;
          const future = d > today;
          const hasFood = logged.has(d);
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={`${dateLabel(d, today)}${hasFood ? ', food logged' : ''}`}
              accessibilityState={{ selected: isSelected, disabled: future }}
              disabled={future}
              onPress={() => onSelect(d)}
              style={({ pressed }) => [
                styles.weekDay,
                { backgroundColor: isSelected ? colors.accent : 'transparent', opacity: future ? 0.35 : pressed ? 0.7 : 1 },
              ]}>
              <AppText variant="caption" color={isSelected ? 'onAccent' : d === today ? 'accent' : 'textTertiary'}>
                {noon(d).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 3)}
              </AppText>
              <AppText variant="h3" color={isSelected ? 'onAccent' : 'text'} numeric>
                {Number(d.slice(8))}
              </AppText>
              <View
                style={[
                  styles.weekDot,
                  { backgroundColor: hasFood ? (isSelected ? colors.onAccent : colors.accent) : 'transparent' },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      {canGoNext ? (
        <IconButton icon="chevron-right" label="Next day" onPress={onNext} color="textSecondary" />
      ) : (
        <View style={styles.weekSpacer} />
      )}
    </View>
  );
}

// ───────────────────────────── calories ─────────────────────────────

function BalanceStat({ label, value, hint, color }: { label: string; value: string; hint?: string; color: ColorToken }) {
  const { colors } = useTheme();
  return (
    <View style={styles.flex} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <View style={styles.inline}>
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

function MacroLine({ label, value, target, color }: { label: string; value: number; target: number; color: ColorToken }) {
  const v = Math.round(value);
  const over = target > 0 && v > target;
  return (
    <View style={styles.macro}>
      <View style={styles.macroHead}>
        <AppText variant="caption" color="textSecondary">
          {label}
        </AppText>
        <AppText variant="caption" color={over ? 'warning' : 'text'} numeric>
          {v} / {target} g
        </AppText>
      </View>
      <ProgressBar value={v} target={target} color={color} height={6} accessibilityLabel={`${label} ${v} of ${target} g`} />
    </View>
  );
}

/** The day's headline: what is left, how much is eaten, and the macros under it. */
export function CalorieCard({
  balance,
  dayKind = null,
  totals,
  goal,
}: {
  balance: CalorieBalance;
  dayKind?: DayKind | null;
  totals: Macros;
  goal: Goal | null;
}) {
  const { colors } = useTheme();
  const over = balance.remaining < 0;
  const hasTarget = balance.target > 0;
  const pct = hasTarget ? Math.round((balance.eaten / balance.target) * 100) : null;

  return (
    <Surface style={styles.calorie}>
      <View style={styles.calorieTop}>
        <View
          style={styles.flex}
          accessible
          accessibilityLabel={
            hasTarget
              ? `${fmt(Math.abs(balance.remaining))} kilocalories ${over ? 'over target' : 'left'}`
              : `${fmt(balance.eaten)} kilocalories eaten`
          }>
          <AppText variant="label" color={over ? 'warning' : 'textSecondary'}>
            {hasTarget ? (over ? 'Over target' : 'Calories left') : 'Calories eaten'}
          </AppText>
          <View style={styles.valueRow}>
            <AnimatedNumber
              variant="hero"
              color={over ? 'warning' : 'text'}
              value={hasTarget ? Math.abs(balance.remaining) : balance.eaten}
              format={fmt}
            />
            <AppText variant="bodySecondary">{hasTarget ? (over ? 'kcal over' : 'kcal left') : 'kcal eaten'}</AppText>
          </View>
          {hasTarget ? (
            <AppText variant="caption" color="textTertiary" numeric>
              of your {fmt(balance.target)} kcal target
            </AppText>
          ) : null}
          {dayKind ? (
            <View style={[styles.pill, { backgroundColor: colors.accentMuted }]}>
              <AppText variant="caption" color="accent">
                {dayKind === 'workout' ? 'Workout day target' : 'Rest day target'}
              </AppText>
            </View>
          ) : null}
        </View>
        {pct != null ? (
          <NutritionRing
            value={balance.eaten}
            target={balance.target}
            color={over ? 'warning' : 'calories'}
            size={112}
            stroke={10}
            accessibilityLabel={`${pct} percent of your target eaten`}
            center={
              <View style={styles.center}>
                <AppText variant="h2" color={over ? 'warning' : 'text'} numeric>
                  {pct}%
                </AppText>
                <AppText variant="label" color="textTertiary">
                  eaten
                </AppText>
              </View>
            }
          />
        ) : null}
      </View>

      <View style={[styles.stats, { borderTopColor: colors.border }]}>
        <BalanceStat label="Eaten" value={fmt(balance.eaten)} color="calories" />
        <BalanceStat label="Exercise" value={fmt(balance.burned)} hint="estimate" color="activity" />
        {balance.tdeeKcal ? (
          <BalanceStat label="TDEE" value={fmt(balance.tdeeKcal)} hint="estimate" color="accent" />
        ) : (
          <BalanceStat label="Target" value={fmt(balance.target)} color="accent" />
        )}
      </View>

      {goal ? (
        <View style={styles.macros}>
          <MacroLine label="Protein" value={totals.proteinG} target={goal.proteinTargetG} color="protein" />
          <MacroLine label="Carbs" value={totals.carbsG} target={goal.carbsTargetG} color="carbs" />
          <MacroLine label="Fat" value={totals.fatG} target={goal.fatTargetG} color="fat" />
          <MacroLine label="Fiber" value={totals.fiberG} target={goal.fiberTargetG} color="fiber" />
        </View>
      ) : null}

      <AppText variant="caption" color="textTertiary">
        Your target already includes your activity level, so exercise isn&apos;t added back to it.
      </AppText>
    </Surface>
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

/** Four tiles; the first is the main action and is filled. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.actions}>
      {actions.map((a, i) => {
        const disabled = !a.onPress;
        const primary = i === 0 && !disabled;
        return (
          <PressableScale
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityHint={a.unavailable}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={a.onPress}
            outerStyle={styles.flex}
            style={[
              styles.action,
              { backgroundColor: primary ? colors.accent : colors.surface },
              disabled && { opacity: 0.5 },
            ]}>
            <Icon name={a.icon} size={24} color={primary ? 'onAccent' : disabled ? 'textTertiary' : 'accent'} />
            <AppText variant="caption" color={primary ? 'onAccent' : 'textSecondary'} align="center" numberOfLines={1}>
              {a.unavailable ? 'Soon' : a.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

// ───────────────────────────── up next ─────────────────────────────

/** The best-fitting saved meal for the next meal. Renders nothing without a match. */
export function UpNextCard({
  mealType,
  suggestions,
  onOpen,
  onSeeAll,
}: {
  mealType: MealType;
  suggestions: readonly MealSuggestion[];
  onOpen: (templateId: string) => void;
  onSeeAll: () => void;
}) {
  const { colors } = useTheme();
  const s = suggestions[0];
  if (!s) return null;
  return (
    <Surface style={styles.block}>
      <View style={styles.rowBetween}>
        <AppText variant="label" color="textSecondary">
          Up next · {MEAL_LABELS[mealType]}
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="See all" hitSlop={10} onPress={onSeeAll}>
          <AppText variant="caption" color="accent">
            See all
          </AppText>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${s.name}, ${formatKcal(s.calories)}, ${Math.round(s.proteinG)} g protein, leaves ${formatKcal(s.leavesKcal)}`}
        onPress={() => onOpen(s.id)}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
        <MealBadge mealType={mealType} size={44} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong" numberOfLines={1}>
            {s.name}
          </AppText>
          <AppText variant="caption" numeric numberOfLines={1}>
            {fmt(s.calories)} kcal · {Math.round(s.proteinG)} g protein · fits what&apos;s left
          </AppText>
        </View>
        <View style={[styles.addPill, { backgroundColor: colors.accentMuted }]}>
          <AppText variant="caption" color="accent">
            Add
          </AppText>
        </View>
      </Pressable>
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
        const time = mealTime(m);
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
              <MealBadge mealType={m.mealType} size={36} />
              <View style={styles.flex}>
                <View style={styles.inline}>
                  <AppText variant="bodyStrong">{label}</AppText>
                  {time ? (
                    <AppText variant="caption" color="textTertiary">
                      {time}
                    </AppText>
                  ) : null}
                </View>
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
              style={({ pressed }) => [
                items.length ? styles.mealAdd : styles.mealAddPill,
                { backgroundColor: pressed ? colors.accentMuted : items.length ? colors.surfaceMuted : colors.accentMuted },
              ]}>
              <Icon name="plus" size={16} color="accent" />
              {items.length ? null : (
                <AppText variant="caption" color="accent">
                  Add
                </AppText>
              )}
            </Pressable>
          </View>
        );
      })}
    </Surface>
  );
}

// ───────────────────────────── water & steps ─────────────────────────────

/** Water by the glass. Without a goal it only counts; nothing is assumed. */
export function WaterTile({
  totalMl,
  goalMl,
  onAdd,
  onRemove,
  onSetGoal,
}: {
  totalMl: number;
  goalMl: number;
  onAdd: () => void;
  onRemove: () => void;
  onSetGoal: () => void;
}) {
  const { colors } = useTheme();
  const glasses = waterGlasses(totalMl, goalMl);
  const summary = goalMl > 0 ? `${formatLitres(totalMl)} of ${formatLitres(goalMl)} litres` : `${formatLitres(totalMl)} litres`;
  return (
    <Surface style={[styles.tile, styles.flex]}>
      <View style={styles.inline}>
        <Icon name="water" size={16} color="water" />
        <AppText variant="label" color="textSecondary">
          Water
        </AppText>
      </View>
      <View style={styles.valueRow} accessible accessibilityLabel={`Water: ${summary}`}>
        <AnimatedNumber variant="metric" value={totalMl} format={formatLitres} />
        <AppText variant="caption" numeric>
          {goalMl > 0 ? `/ ${formatLitres(goalMl)} L` : 'L'}
        </AppText>
      </View>
      {glasses ? (
        <View style={styles.glasses} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {Array.from({ length: glasses.count }, (_, i) => (
            <FadeFill key={i} on={i < glasses.filled} from={colors.surfaceMuted} to={colors.water} style={styles.glass} />
          ))}
        </View>
      ) : goalMl > 0 ? (
        <ProgressBar value={totalMl} target={goalMl} color="water" height={6} accessibilityLabel="Water" />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Set a water goal" hitSlop={8} onPress={onSetGoal}>
          <AppText variant="caption" color="accent">
            Set a water goal
          </AppText>
        </Pressable>
      )}
      <View style={styles.inline}>
        {totalMl > 0 ? <IconButton icon="minus" label="Remove last drink" onPress={onRemove} color="textSecondary" filled /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add a ${GLASS_ML} ml glass of water`}
          onPress={onAdd}
          style={({ pressed }) => [styles.waterAdd, { backgroundColor: colors.blueMuted, opacity: pressed ? 0.7 : 1 }]}>
          <AppText variant="caption" color="water">
            + {GLASS_ML} ml
          </AppText>
        </Pressable>
      </View>
    </Surface>
  );
}

/** Today's steps toward the user's own goal; no goal, no ring. */
export function StepsTile({ steps, goal, onPress }: { steps: number | null; goal: number; onPress: () => void }) {
  const reached = steps != null && goal > 0 && steps >= goal;
  const caption =
    steps == null ? 'No step data yet' : goal <= 0 ? 'No daily goal set' : reached ? 'Goal reached' : `${fmt(goal - steps)} to your goal`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens Activity"
      onPress={onPress}
      style={({ pressed }) => [styles.flex, { opacity: pressed ? 0.8 : 1 }]}>
      <Surface style={[styles.tile, styles.flex]}>
        <View style={styles.inline}>
          <Icon name="shoe-print" size={16} color="activity" />
          <AppText variant="label" color="textSecondary">
            Steps
          </AppText>
        </View>
        <View style={styles.stepsBody}>
          {steps != null && goal > 0 ? (
            <NutritionRing
              value={steps}
              target={goal}
              color={reached ? 'gold' : 'activity'}
              size={56}
              stroke={6}
              center={
                <AppText variant="caption" color={reached ? 'gold' : 'text'} numeric>
                  {Math.min(999, Math.round((steps / goal) * 100))}%
                </AppText>
              }
            />
          ) : null}
          <View style={styles.flex} accessible accessibilityLabel={`Steps: ${steps == null ? '—' : fmt(steps)}`}>
            <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit>
              {steps == null ? '—' : fmt(steps)}
            </AppText>
          </View>
        </View>
        <AppText variant="caption" color={reached ? 'gold' : 'textTertiary'} numberOfLines={2}>
          {caption}
        </AppText>
      </Surface>
    </Pressable>
  );
}

// ───────────────────────────── workouts ─────────────────────────────

/** A tiny outline of a tracked route, or the workout's icon. */
function WorkoutThumb({ workout }: { workout: WorkoutSummary }) {
  const { colors } = useTheme();
  const tracked = isTrackedWorkout(workout);
  const route = useWorkoutRoute(workout.id, tracked).data;
  const layout = route ? layoutRoute(route, 44, 44, 6) : null;
  const cardio = workout.type === 'cardio';
  return (
    <View style={[styles.thumb, { backgroundColor: cardio ? colors.coralMuted : colors.activityMuted }]}>
      {layout ? (
        <Svg width={44} height={44}>
          {layout.segments.map((seg, i) => (
            <Polyline
              key={i}
              points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={colors.coral}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      ) : (
        <Icon name={tracked ? 'map-marker-path' : cardio ? 'run' : 'dumbbell'} size={20} color={cardio ? 'coral' : 'activity'} />
      )}
    </View>
  );
}

/** The day's workouts, each with its numbers; a quiet line when there are none. */
export function TodayWorkouts({
  workouts,
  activeKcal,
  onOpen,
}: {
  workouts: readonly WorkoutSummary[];
  activeKcal: number | null;
  onOpen: (id: string) => void;
}) {
  const { colors } = useTheme();
  if (workouts.length === 0) {
    return (
      <Surface style={styles.block}>
        <AppText variant="bodySecondary">
          No workouts logged.
          {activeKcal != null ? ` Health Connect active energy: ${fmt(activeKcal)} kcal (not added to your budget).` : ''}
        </AppText>
      </Surface>
    );
  }
  return (
    <Surface padded={false}>
      {workouts.map((w, i) => {
        const title = workoutTitle(w);
        const subtitle = workoutSubtitle(w);
        return (
          <Pressable
            key={w.id}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${subtitle}`}
            onPress={() => onOpen(w.id)}
            style={({ pressed }) => [
              styles.workoutRow,
              i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
              pressed && { opacity: 0.6 },
            ]}>
            <WorkoutThumb workout={w} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {title}
              </AppText>
              <AppText variant="caption" numeric numberOfLines={1}>
                {subtitle}
              </AppText>
            </View>
            <Icon name="chevron-right" color="textTertiary" />
          </Pressable>
        );
      })}
    </Surface>
  );
}

// ───────────────────────────── weight ─────────────────────────────

function Sparkline({ values, width = 112, height = 40 }: { values: readonly number[]; width?: number; height?: number }) {
  const { colors } = useTheme();
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pad = 3;
  const pts = values
    .map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (width - pad * 2);
      const y = pad + (1 - (v - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polyline points={pts} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function WeightTile({
  latest,
  trend,
  series,
  unit,
  onLog,
}: {
  latest: BodyweightEntry | null;
  trend: WeightChange | null;
  series: readonly BodyweightEntry[];
  unit: WeightUnit;
  onLog: () => void;
}) {
  const change = trend ? weightFromKg(Math.abs(trend.changeKg), unit) : 0;
  const direction =
    !trend || trend.changeKg === 0 ? 'No change' : trend.changeKg < 0 ? `Down ${change} ${unit}` : `Up ${change} ${unit}`;
  return (
    <Surface style={styles.block}>
      <View style={styles.row}>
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
        <Sparkline values={series.map((e) => e.weightKg)} />
      </View>
      <Button label="Log weight" variant="secondary" icon="scale-bathroom" onPress={onLog} fullWidth />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Space.xs + 2 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  center: { alignItems: 'center' },
  avatar: {
    width: TouchTarget - 4,
    height: TouchTarget - 4,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs + 2,
    borderRadius: Radius.pill,
  },
  week: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  weekDays: { flex: 1, flexDirection: 'row', justifyContent: 'space-between' },
  weekDay: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: Space.sm,
    minWidth: 38,
    borderRadius: Radius.pill,
  },
  weekSpacer: { width: TouchTarget },
  weekDot: { width: 5, height: 5, borderRadius: 3 },
  calorie: { gap: Space.lg, borderRadius: Radius.xl - 4, padding: Space.xl },
  calorieTop: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  pill: {
    alignSelf: 'flex-start',
    marginTop: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  stats: { flexDirection: 'row', gap: Space.sm, paddingTop: Space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  macros: { gap: Space.md },
  macro: { gap: Space.xs },
  macroHead: { flexDirection: 'row', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', gap: Space.sm },
  action: {
    height: 84,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.xs,
  },
  addPill: { paddingHorizontal: Space.lg, paddingVertical: Space.sm, borderRadius: Radius.pill },
  mealRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingLeft: Space.lg, paddingRight: Space.md },
  mealMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingVertical: Space.md,
    minHeight: TouchTarget + 12,
  },
  mealAdd: { width: 32, height: 32, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  mealAddPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: Space.md,
    height: 32,
    borderRadius: Radius.pill,
  },
  tile: { gap: Space.sm },
  tiles: { flexDirection: 'row', gap: Space.md },
  glasses: { flexDirection: 'row', gap: 3 },
  glass: { flex: 1, height: 18, borderRadius: 3 },
  waterAdd: {
    flex: 1,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsBody: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  thumb: { width: 44, height: 44, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    minHeight: TouchTarget + 12,
  },
});

/** Two tiles side by side. */
export function TileRow({ children }: { children: ReactNode }) {
  return <View style={styles.tiles}>{children}</View>;
}
