import type { BodyweightEntry, DaySummary, Goal, LoggingStreak, MealType, WeightUnit, WorkoutSummary } from '@thrumwell/db';
import { weightFromKg, type CalorieBalance, type DayKind, type Macros, type WeightChange } from '@thrumwell/nutrition-core';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { dayOffsets } from '@/components/charts/charts';
import {
  AnimatedNumber,
  AppText,
  BentoGrid,
  FadeFill,
  Icon,
  IconBadge,
  IconButton,
  NutritionRing,
  PressableScale,
  ProgressBar,
  Surface,
  Tag,
  type IconName,
} from '@/components/ui';
import { UNKNOWN_TARGET } from '@/features/goals/day-targets';
import { MealBadge } from '@/features/food/components';
import { MealPicture } from '@/features/food/diary';
import { dateLabel, formatKcal, MEAL_LABELS } from '@/features/food/format';
import { shortDate } from '@/features/progress/format';
import { layoutRoute } from '@/features/tracking/route-geometry';
import { isTrackedWorkout, workoutSubtitle, workoutTitle } from '@/features/workouts/format';
import { useWorkoutRoute } from '@/features/workouts/queries';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, TouchTarget, type ColorToken } from '@/theme/tokens';

import { Leaves } from './leaves';
import type { MealSuggestion } from './suggestions';
import { formatLitres, GLASS_ML, waterGlasses } from './water';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

export function greeting(hour: number): string {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// ───────────────────────────── header ─────────────────────────────

/** Quiet encouragement from two days on; a broken streak is never pointed out. */
export function StreakChip({ streak }: { streak: LoggingStreak }) {
  if (streak.days < 2) return null;
  const note = streak.loggedToday ? 'Today is counted.' : 'Log a meal to add today.';
  return (
    <Tag
      label={`${streak.days}-day logging streak`}
      tone="gold"
      icon="fire"
      accessibilityLabel={`${streak.days}-day logging streak. ${note}`}
    />
  );
}

// ───────────────────────────── calories ─────────────────────────────

function BalanceStat({
  icon,
  label,
  value,
  hint,
  color,
}: {
  icon: IconName;
  label: string;
  value: string;
  hint?: string;
  color: ColorToken;
}) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <Icon name={icon} size={22} color={color} />
      <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
      <AppText variant="caption" align="center">
        {label}
        {hint ? ` (${hint})` : ''}
      </AppText>
    </View>
  );
}

const RING = 208;
/** The ring doesn't grow with the text size, so the words inside it only grow this far. */
const RING_TEXT = 1.2;

/** The day's headline, set straight on the page: what is left, and what makes it up. */
export function CalorieHero({
  balance,
  dayKind = null,
  unknownTarget = false,
}: {
  balance: CalorieBalance;
  dayKind?: DayKind | null;
  /** The day is from before targets were recorded. */
  unknownTarget?: boolean;
}) {
  const { colors } = useTheme();
  const hasTarget = balance.target > 0;
  const over = hasTarget && balance.remaining < 0;
  const pct = hasTarget ? Math.round((balance.eaten / balance.target) * 100) : 0;
  const tone = over ? 'warning' : 'text';

  return (
    <View style={styles.hero}>
      <View style={styles.ring}>
        <Leaves />
        <NutritionRing
          value={balance.eaten}
          target={balance.target}
          color={over ? 'warning' : 'accent'}
          size={RING}
          stroke={16}
          accessibilityLabel={hasTarget ? `${pct} percent of your target eaten` : unknownTarget ? UNKNOWN_TARGET : 'No calorie target set'}
          center={
            <View
              style={styles.center}
              accessible
              accessibilityLabel={
                hasTarget
                  ? `${fmt(Math.abs(balance.remaining))} kilocalories ${over ? 'over target' : 'left'}`
                  : `${fmt(balance.eaten)} kilocalories eaten`
              }>
              <Icon name="fire" size={26} color={over ? 'warning' : 'calories'} />
              <AnimatedNumber
                variant="display"
                color={tone}
                value={hasTarget ? Math.abs(balance.remaining) : balance.eaten}
                format={fmt}
              />
              <AppText variant="bodyStrong" color={tone} align="center" maxFontSizeMultiplier={RING_TEXT}>
                {hasTarget ? (over ? 'kcal over' : 'kcal left') : 'kcal eaten'}
              </AppText>
              {hasTarget ? (
                <AppText variant="bodySecondary" numeric align="center" maxFontSizeMultiplier={RING_TEXT}>
                  of {fmt(balance.target)} kcal
                </AppText>
              ) : null}
            </View>
          }
        />
      </View>

      {dayKind ? (
        <View style={styles.center}>
          <Tag label={dayKind === 'workout' ? 'Workout day target' : 'Rest day target'} tone="accent" />
        </View>
      ) : null}

      <View style={styles.stats}>
        <BalanceStat icon="silverware-fork-knife" label="Eaten" value={fmt(balance.eaten)} color="calories" />
        <View style={[styles.statRule, { backgroundColor: colors.border }]} />
        <BalanceStat icon="run" label="Exercise" value={fmt(balance.burned)} hint="estimate" color="activity" />
        <View style={[styles.statRule, { backgroundColor: colors.border }]} />
        {balance.tdeeKcal ? (
          <BalanceStat icon="lightning-bolt-outline" label="TDEE" value={fmt(balance.tdeeKcal)} hint="estimate" color="accent" />
        ) : (
          <BalanceStat icon="target" label="Target" value={unknownTarget ? '—' : fmt(balance.target)} color="accent" />
        )}
      </View>

      {unknownTarget ? (
        <AppText variant="caption" align="center">
          {UNKNOWN_TARGET}
        </AppText>
      ) : null}
      {balance.burned > 0 && hasTarget ? (
        <AppText variant="caption" color="textTertiary" align="center">
          Your target already includes your activity level, so exercise isn&apos;t added back to it.
        </AppText>
      ) : null}
    </View>
  );
}

function MacroColumn({
  label,
  value,
  target,
  color,
  atLeast,
}: {
  label: string;
  value: number;
  target: number;
  color: ColorToken;
  /** A target to reach rather than stay under, so passing it is not a warning. */
  atLeast?: boolean;
}) {
  const v = Math.round(value);
  const over = !atLeast && target > 0 && v > target;
  return (
    <View style={styles.macro}>
      <AppText variant="caption" color={color} numberOfLines={1}>
        {label}
      </AppText>
      <View style={styles.macroValue}>
        <AppText variant="h2" color={over ? 'warning' : 'text'} numeric>
          {v}
        </AppText>
        <AppText variant="caption" numeric numberOfLines={1} style={styles.shrink}>
          /{target} g
        </AppText>
      </View>
      <ProgressBar value={v} target={target} color={color} height={6} accessibilityLabel={`${label} ${v} of ${target} g`} />
    </View>
  );
}

/** The four macros side by side, each against its own target. */
export function MacrosCard({ totals, goal }: { totals: Macros; goal: Goal }) {
  return (
    <Surface>
      <BentoGrid columns={4}>
        <MacroColumn label="Protein" value={totals.proteinG} target={goal.proteinTargetG} color="protein" atLeast />
        <MacroColumn label="Carbs" value={totals.carbsG} target={goal.carbsTargetG} color="carbs" />
        <MacroColumn label="Fat" value={totals.fatG} target={goal.fatTargetG} color="fat" />
        <MacroColumn label="Fiber" value={totals.fiberG} target={goal.fiberTargetG} color="fiber" atLeast />
      </BentoGrid>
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
  const { colors, card } = useTheme();
  return (
    <BentoGrid columns={4}>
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
              !primary && card,
              disabled && { opacity: 0.5 },
            ]}>
            <Icon name={a.icon} size={24} color={primary ? 'onAccent' : disabled ? 'textTertiary' : 'accent'} />
            <AppText variant="caption" color={primary ? 'onAccent' : 'textSecondary'} align="center" numberOfLines={1}>
              {a.unavailable ? 'Soon' : a.label}
            </AppText>
          </PressableScale>
        );
      })}
    </BentoGrid>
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

/** The day's four meals at a glance. A logged meal opens the diary, an empty one goes straight to adding food. */
export function MealsSummary({ day, onOpen, onAdd }: { day: DaySummary; onOpen: () => void; onAdd: (meal: MealType) => void }) {
  return (
    <Surface style={styles.meals}>
      <BentoGrid columns={4}>
        {day.meals.map((m) => {
          const foods = m.logs.flatMap((l) => l.items).map((it) => it.name);
          const label = MEAL_LABELS[m.mealType];
          const logged = foods.length > 0;
          return (
            <PressableScale
              key={m.mealType}
              accessibilityRole="button"
              accessibilityLabel={
                logged ? `${label}, ${formatKcal(m.totals.calories)}, ${foods.join(', ')}` : `${label}, nothing logged. Add food`
              }
              onPress={() => (logged ? onOpen() : onAdd(m.mealType))}
              style={styles.meal}>
              <MealPicture meal={m} size={48} emptySize={48} />
              <AppText variant="caption" numberOfLines={1}>
                {label}
              </AppText>
              {logged ? (
                <AppText variant="bodyStrong" numeric numberOfLines={1}>
                  {fmt(m.totals.calories)}
                  <AppText variant="caption"> kcal</AppText>
                </AppText>
              ) : (
                <View style={styles.mealAdd}>
                  <Icon name="plus" size={16} color="accent" />
                  <AppText variant="caption" color="accent">
                    Add
                  </AppText>
                </View>
              )}
            </PressableScale>
          );
        })}
      </BentoGrid>
    </Surface>
  );
}

// ───────────────────────────── tiles ─────────────────────────────

function TileHeader({ icon, label, color }: { icon: IconName; label: string; color: ColorToken }) {
  return (
    <View style={styles.inline}>
      <Icon name={icon} size={18} color={color} />
      <AppText variant="bodySecondary" color="text">
        {label}
      </AppText>
    </View>
  );
}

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
    <Surface style={[styles.tile, styles.tinted, { backgroundColor: colors.blueMuted }]}>
      <TileHeader icon="water" label="Water" color="water" />
      <View style={styles.valueRow} accessible accessibilityLabel={`Water: ${summary}`}>
        <AnimatedNumber variant="metric" value={totalMl} format={formatLitres} />
        <AppText variant="caption" numeric>
          {goalMl > 0 ? `/ ${formatLitres(goalMl)} L` : 'L'}
        </AppText>
      </View>
      {glasses ? (
        <View style={styles.glasses} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {Array.from({ length: glasses.count }, (_, i) => (
            <FadeFill key={i} on={i < glasses.filled} from={colors.surface} to={colors.water} style={styles.glass} />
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
      <View style={styles.waterButtons}>
        {totalMl > 0 ? <IconButton icon="minus" label="Remove last drink" onPress={onRemove} color="water" /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add a ${GLASS_ML} ml glass of water`}
          onPress={onAdd}
          style={({ pressed }) => [styles.waterAdd, { backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }]}>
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
  const value = steps == null ? '—' : fmt(steps);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Steps: ${value}`}
      accessibilityValue={{ text: caption }}
      accessibilityHint="Opens Activity"
      onPress={onPress}
      outerStyle={styles.flex}
      style={styles.flex}>
      <Surface style={styles.tile}>
        <TileHeader icon="shoe-print" label="Steps" color="activity" />
        {steps != null && goal > 0 ? (
          <View style={styles.center}>
            <NutritionRing
              value={steps}
              target={goal}
              color={reached ? 'gold' : 'activity'}
              size={84}
              stroke={9}
              center={
                <AppText variant="bodyStrong" color={reached ? 'gold' : 'text'} numeric>
                  {Math.min(999, Math.round((steps / goal) * 100))}%
                </AppText>
              }
            />
          </View>
        ) : steps == null ? (
          <IconBadge icon="shoe-print" size={64} />
        ) : null}
        <View>
          <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit>
            {value}
          </AppText>
          <AppText variant="caption" color={reached ? 'gold' : 'textSecondary'}>
            {caption}
          </AppText>
        </View>
      </Surface>
    </PressableScale>
  );
}

// ───────────────────────────── workouts ─────────────────────────────

/** A tiny outline of a tracked route, or the workout's icon. */
function WorkoutThumb({ workout, size = 44 }: { workout: WorkoutSummary; size?: number }) {
  const { colors } = useTheme();
  const tracked = isTrackedWorkout(workout);
  const route = useWorkoutRoute(workout.id, tracked).data;
  const layout = route ? layoutRoute(route, size, size, 6) : null;
  const cardio = workout.type === 'cardio';
  return (
    <View style={[styles.thumb, { width: size, height: size, backgroundColor: cardio ? colors.coralMuted : colors.activityMuted }]}>
      {layout ? (
        <Svg width={size} height={size}>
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
        <Icon name={tracked ? 'map-marker-path' : cardio ? 'run' : 'dumbbell'} size={Math.round(size * 0.45)} color={cardio ? 'coral' : 'activity'} />
      )}
    </View>
  );
}

/** The day's workout, or a quiet line when there is none. */
export function WorkoutTile({
  workout,
  activeKcal,
  onOpen,
}: {
  workout: WorkoutSummary | null;
  activeKcal: number | null;
  onOpen: (id: string) => void;
}) {
  if (!workout) {
    return (
      <Surface style={styles.tile}>
        <TileHeader icon="run" label="Workout" color="activity" />
        <IconBadge icon="dumbbell" size={64} />
        <View style={styles.block}>
          <AppText variant="bodySecondary">No workouts logged.</AppText>
          {activeKcal != null ? (
            <AppText variant="caption">Health Connect active energy: {fmt(activeKcal)} kcal (not added to your budget).</AppText>
          ) : null}
        </View>
      </Surface>
    );
  }
  const title = workoutTitle(workout);
  const subtitle = workoutSubtitle(workout);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={() => onOpen(workout.id)}
      outerStyle={styles.flex}
      style={styles.flex}>
      <Surface style={styles.tile}>
        <TileHeader icon="run" label="Workout" color="activity" />
        <WorkoutThumb workout={workout} size={64} />
        <View>
          <AppText variant="h3" numberOfLines={2}>
            {title}
          </AppText>
          <AppText variant="caption" numeric>
            {subtitle}
          </AppText>
        </View>
      </Surface>
    </PressableScale>
  );
}

/** Two or more workouts in a day: a row for each, so every one can be opened. */
export function WorkoutList({ workouts, onOpen }: { workouts: readonly WorkoutSummary[]; onOpen: (id: string) => void }) {
  const { colors } = useTheme();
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

function Sparkline({ points }: { points: readonly { date: string; value: number }[] }) {
  const { colors } = useTheme();
  const values = points.map((p) => p.value);
  if (values.length < 2) return null;
  // Drawn at this size, then scaled to the tile's width.
  const width = 128;
  const height = 48;
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const pad = 3;
  const days = dayOffsets(points);
  const share = (i: number) => (days ? days[i]! / days[days.length - 1]! : i / (values.length - 1));
  const pts = values
    .map((v, i) => {
      const x = pad + share(i) * (width - pad * 2);
      const y = pad + (1 - (v - min) / span) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <Svg
      width="100%"
      viewBox={`0 0 ${width} ${height}`}
      style={{ aspectRatio: width / height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Polyline points={pts} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function WeightTile({
  latest,
  trend,
  series,
  unit,
  isToday,
  onLog,
}: {
  latest: BodyweightEntry | null;
  trend: WeightChange | null;
  series: readonly BodyweightEntry[];
  unit: WeightUnit;
  /** On another day "Yesterday" would read as the day before that one, so the weigh-in gets its full date. */
  isToday: boolean;
  onLog: () => void;
}) {
  const change = trend ? weightFromKg(Math.abs(trend.changeKg), unit) : 0;
  const direction =
    !trend || trend.changeKg === 0 ? 'No change' : trend.changeKg < 0 ? `Down ${change} ${unit}` : `Up ${change} ${unit}`;
  return (
    <Surface style={styles.tile}>
      <View style={styles.rowBetween}>
        <TileHeader icon="scale-bathroom" label="Weight" color="accent" />
        <View style={styles.corner}>
          <IconButton icon="plus" label="Log weight" onPress={onLog} color="accent" />
        </View>
      </View>
      {latest ? (
        <>
          <View accessible accessibilityLabel={`Latest weight ${weightFromKg(latest.weightKg, unit)} ${unit}`} style={styles.valueRow}>
            <AppText variant="metric" numeric>
              {weightFromKg(latest.weightKg, unit)}
            </AppText>
            <AppText variant="caption" numberOfLines={1} style={styles.shrink}>
              {unit} · {isToday ? dateLabel(latest.localDate) : shortDate(latest.localDate)}
            </AppText>
          </View>
          <Sparkline points={series.map((e) => ({ date: e.localDate, value: e.weightKg }))} />
          <AppText variant="caption">
            {trend
              ? `${direction} over ${trend.spanDays === 1 ? '1 day' : `${trend.spanDays} days`}`
              : 'Log another weigh-in to see your trend.'}
          </AppText>
        </>
      ) : (
        <AppText variant="bodySecondary">No weigh-ins yet.</AppText>
      )}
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
  hero: { alignItems: 'center', gap: Space.xl },
  ring: { alignSelf: 'stretch', alignItems: 'center', marginHorizontal: -Space.xl },
  stats: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center' },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: Space.xs },
  statRule: { width: 1, height: 44 },
  shrink: { flexShrink: 1 },
  macro: { gap: Space.xs + 2 },
  macroValue: { flexDirection: 'row', alignItems: 'baseline', gap: 1 },
  action: {
    minHeight: 72,
    paddingVertical: Space.md,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xs + 2,
    paddingHorizontal: Space.xs,
  },
  addPill: { paddingHorizontal: Space.lg, paddingVertical: Space.sm, borderRadius: Radius.pill },
  meals: { paddingHorizontal: Space.sm },
  meal: { alignItems: 'center', gap: Space.xs, minHeight: TouchTarget },
  mealAdd: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 24 },
  tile: { flexGrow: 1, gap: Space.md, justifyContent: 'space-between' },
  tinted: { borderColor: 'transparent', boxShadow: 'none' },
  /** The 48 dp button sits in the corner without making the header taller. */
  corner: { margin: -Space.md, marginVertical: -14 },
  waterButtons: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  glasses: { flexDirection: 'row', gap: 3 },
  glass: { flex: 1, height: 18, borderRadius: 3 },
  waterAdd: {
    flex: 1,
    height: TouchTarget,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    minHeight: TouchTarget + 12,
  },
});
