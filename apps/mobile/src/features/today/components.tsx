import type { BodyweightEntry, DaySummary, LoggingStreak, MealType, WeightUnit, WorkoutSummary } from '@thrumwell/db';
import { weightFromKg, type CalorieBalance, type DayKind, type WeightChange } from '@thrumwell/nutrition-core';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { dayOffsets } from '@/components/charts/charts';
import {
  AnimatedNumber,
  AppText,
  FeatureCard,
  Icon,
  IconButton,
  NutritionRing,
  PressableScale,
  ProgressBar,
  SectionHeader,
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
import { Border, FontFamily, Radius, Space, TouchTarget } from '@/theme/tokens';

import type { MealSuggestion } from './suggestions';
import { GLASS_ML } from './water';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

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

function BalanceStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <AppText variant="h2" color="onFeature" numeric numberOfLines={1} adjustsFontSizeToFit style={styles.statValue}>
        {value}
      </AppText>
      <AppText variant="bodySecondary" color="onFeatureMuted" align="center">
        {label}
      </AppText>
      {hint ? (
        <AppText variant="caption" color="onFeatureMuted" align="center">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const RING = 200;
/** The ring doesn't grow with the text size, so the words inside it only grow this far. */
const RING_TEXT = 1.1;

const TARGET_LABEL: Record<DayKind | 'daily', string> = {
  daily: 'Daily target',
  workout: 'Workout day target',
  rest: 'Rest day target',
};

/** The day's headline and the screen's one dark card: what is left, and what makes it up. */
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
  const tone = over ? 'featureWarning' : 'lime';
  const rule = { backgroundColor: colors.featureLine };

  return (
    <FeatureCard>
      <View style={styles.heroHead}>
        <View style={styles.inline}>
          <Icon name="fire" size={20} color="onFeature" />
          <AppText variant="h3" color="onFeature">
            Calorie balance
          </AppText>
        </View>
        {hasTarget ? (
          <View style={[styles.heroTag, { backgroundColor: colors.featureRaised, borderColor: colors.featureLine }]}>
            <AppText variant="caption" color="lime" style={styles.strong}>
              {TARGET_LABEL[dayKind ?? 'daily']}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.center}>
        <NutritionRing
          value={balance.eaten}
          target={balance.target}
          color={tone}
          track="featureLine"
          endDot="feature"
          size={RING}
          stroke={12}
          accessibilityLabel={
            hasTarget ? `${pct} percent of your target eaten` : unknownTarget ? UNKNOWN_TARGET : 'No calorie target set'
          }
          center={
            <View
              style={styles.center}
              accessible
              accessibilityLabel={
                hasTarget
                  ? `${fmt(Math.abs(balance.remaining))} kilocalories ${over ? 'over target' : 'left'}`
                  : `${fmt(balance.eaten)} kilocalories eaten`
              }>
              <AnimatedNumber
                variant="hero"
                color="onFeature"
                value={hasTarget ? Math.abs(balance.remaining) : balance.eaten}
                format={fmt}
                maxFontSizeMultiplier={1}
              />
              <AppText variant="bodyStrong" color={tone} align="center" maxFontSizeMultiplier={RING_TEXT}>
                {hasTarget ? (over ? 'kcal over' : 'kcal left') : 'kcal eaten'}
              </AppText>
              {hasTarget ? (
                <AppText variant="bodySecondary" color="onFeatureMuted" numeric align="center" maxFontSizeMultiplier={RING_TEXT}>
                  of {fmt(balance.target)} kcal
                </AppText>
              ) : null}
            </View>
          }
        />
      </View>

      <View style={[styles.heroRule, rule]} />
      <View style={styles.stats}>
        <BalanceStat label="Eaten" value={fmt(balance.eaten)} />
        <View style={[styles.statRule, rule]} />
        <BalanceStat label="Exercise" value={fmt(balance.burned)} hint="estimate" />
        <View style={[styles.statRule, rule]} />
        {balance.tdeeKcal ? (
          <BalanceStat label="TDEE" value={fmt(balance.tdeeKcal)} hint="estimate" />
        ) : (
          <BalanceStat label="Target" value={unknownTarget ? '—' : fmt(balance.target)} />
        )}
      </View>

      {unknownTarget ? (
        <AppText variant="caption" color="onFeatureMuted" align="center">
          {UNKNOWN_TARGET}
        </AppText>
      ) : null}
      {balance.burned > 0 && hasTarget ? (
        <AppText variant="caption" color="onFeatureMuted" align="center">
          Your target already includes your activity level, so exercise isn&apos;t added back to it.
        </AppText>
      ) : null}
    </FeatureCard>
  );
}

// ───────────────────────────── up next ─────────────────────────────

/** The best-fitting saved meal for the next meal. Renders nothing without a match. */
export function UpNext({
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
    <View>
      <SectionHeader title={`Up next · ${MEAL_LABELS[mealType]}`} actionLabel="See all" onAction={onSeeAll} />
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
    </View>
  );
}

// ───────────────────────────── meals ─────────────────────────────

/** The day's four meals. A logged meal opens the diary, an empty one goes straight to adding food. */
export function MealsSummary({ day, onOpen, onAdd }: { day: DaySummary; onOpen: () => void; onAdd: (meal: MealType) => void }) {
  const { colors } = useTheme();
  return (
    <View>
      {day.meals.map((m, i) => {
        const foods = m.logs.flatMap((l) => l.items).map((it) => it.name);
        const label = MEAL_LABELS[m.mealType];
        const logged = foods.length > 0;
        return (
          <Pressable
            key={m.mealType}
            accessibilityRole="button"
            accessibilityLabel={
              logged ? `${label}, ${formatKcal(m.totals.calories)}, ${foods.join(', ')}` : `${label}, nothing logged. Add food`
            }
            onPress={() => (logged ? onOpen() : onAdd(m.mealType))}
            style={({ pressed }) => [
              styles.meal,
              i > 0 && { borderTopColor: colors.border, borderTopWidth: Border.width },
              pressed && { opacity: 0.6 },
            ]}>
            <MealPicture meal={m} size={44} emptySize={44} />
            <View style={styles.flex}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {label}
              </AppText>
              <AppText variant="bodySecondary" numberOfLines={1}>
                {logged ? foods.join(' · ') : 'Nothing logged yet'}
              </AppText>
            </View>
            {logged ? (
              <AppText variant="label" color="text" numeric>
                {formatKcal(m.totals.calories)}
              </AppText>
            ) : (
              <View style={styles.mealAdd}>
                <Icon name="plus" size={16} color="accent" />
                <AppText variant="label" color="accent">
                  Add
                </AppText>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

// ───────────────────────────── tiles ─────────────────────────────

function TileHeader({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.inline}>
      <Icon name={icon} size={20} color="textSecondary" />
      <AppText variant="bodySecondary" style={styles.strong}>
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
  const summary = goalMl > 0 ? `${fmt(totalMl)} of ${fmt(goalMl)} ml` : `${fmt(totalMl)} ml`;
  return (
    <Surface style={styles.tile}>
      <TileHeader icon="water-outline" label="Water" />
      <View accessible accessibilityLabel={`Water: ${summary}`}>
        <AnimatedNumber variant="metric" value={totalMl} format={(n) => `${fmt(n)} ml`} />
        {goalMl > 0 ? (
          <AppText variant="bodySecondary" numeric>
            of {fmt(goalMl)} ml
          </AppText>
        ) : null}
      </View>
      {goalMl > 0 ? (
        <ProgressBar value={totalMl} target={goalMl} color="water" height={6} accessibilityLabel="Water" />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Set a water goal" hitSlop={12} onPress={onSetGoal}>
          <AppText variant="label" color="accent">
            Set a water goal
          </AppText>
        </Pressable>
      )}
      <View style={styles.waterButtons}>
        {totalMl > 0 ? <IconButton icon="minus" label="Remove last drink" onPress={onRemove} color="accent" filled /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add a ${GLASS_ML} ml glass of water`}
          onPress={onAdd}
          style={({ pressed }) => [styles.waterAdd, { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 }]}>
          <AppText variant="label" color="accent">
            + {GLASS_ML} ml
          </AppText>
        </Pressable>
      </View>
    </Surface>
  );
}

/** Today's steps toward the user's own goal; no goal, no bar. */
export function StepsTile({ steps, goal, onPress }: { steps: number | null; goal: number; onPress: () => void }) {
  const reached = steps != null && goal > 0 && steps >= goal;
  const caption =
    steps == null
      ? 'No step data yet'
      : goal <= 0
        ? 'No daily goal set'
        : reached
          ? 'Goal reached'
          : `${fmt(goal - steps)} to your goal`;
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
        <TileHeader icon="shoe-print" label="Steps" />
        <View>
          <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit>
            {value}
          </AppText>
          <AppText variant="bodySecondary" color={reached ? 'gold' : 'textSecondary'}>
            {caption}
          </AppText>
        </View>
        {steps != null && goal > 0 ? (
          <ProgressBar value={steps} target={goal} color={reached ? 'gold' : 'activity'} height={6} accessibilityLabel="Steps" />
        ) : null}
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
    <View style={[styles.thumb, { width: size, height: size, backgroundColor: colors.surfaceMuted }]}>
      {layout ? (
        <Svg width={size} height={size}>
          {layout.segments.map((seg, i) => (
            <Polyline
              key={i}
              points={seg.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={colors.accent}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      ) : (
        <Icon name={tracked ? 'map-marker-path' : cardio ? 'run' : 'dumbbell'} size={Math.round(size * 0.45)} color="accent" />
      )}
    </View>
  );
}

/** The day's workout, or a quiet line when there is none. */
export function WorkoutTile({
  workout,
  activeKcal,
  onOpen,
  onLog,
}: {
  workout: WorkoutSummary | null;
  activeKcal: number | null;
  onOpen: (id: string) => void;
  onLog: () => void;
}) {
  if (!workout) {
    return (
      <Surface style={styles.tile}>
        <TileHeader icon="pulse" label="Workout" />
        <AppText variant="bodySecondary" style={styles.flex}>
          No workouts logged.
          {activeKcal != null ? ` Health Connect active energy: ${fmt(activeKcal)} kcal (not added to your budget).` : ''}
        </AppText>
        <Pressable accessibilityRole="button" accessibilityLabel="Log workout" onPress={onLog} style={styles.tileAction}>
          <AppText variant="label" color="accent">
            Log workout
          </AppText>
        </Pressable>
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
        <TileHeader icon="pulse" label="Workout" />
        <WorkoutThumb workout={workout} size={56} />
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
    <View>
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
              i > 0 && { borderTopColor: colors.border, borderTopWidth: Border.width },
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
    </View>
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
        <TileHeader icon="scale-bathroom" label="Weight" />
        <View style={styles.corner}>
          <IconButton icon="plus" label="Log weight" onPress={onLog} color="accent" />
        </View>
      </View>
      {latest ? (
        <>
          <View
            accessible
            accessibilityLabel={`Latest weight ${weightFromKg(latest.weightKg, unit)} ${unit}`}
            style={styles.valueRow}>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: Space.xs + 2 },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  center: { alignItems: 'center' },
  // Wraps with large text instead of squeezing.
  heroHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm },
  heroTag: { borderWidth: Border.width, borderRadius: Radius.pill, paddingHorizontal: Space.md, paddingVertical: Space.xs },
  heroRule: { height: Border.width },
  strong: { fontFamily: FontFamily.semiBold },
  stats: { flexDirection: 'row' },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: Space.xs },
  statValue: { fontFamily: FontFamily.bold },
  statRule: { width: Border.width },
  shrink: { flexShrink: 1 },
  addPill: { paddingHorizontal: Space.lg, paddingVertical: Space.sm, borderRadius: Radius.pill },
  meal: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md },
  mealAdd: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tileAction: { minHeight: TouchTarget, justifyContent: 'center' },
  tile: { flexGrow: 1, gap: Space.md },
  /** The 48 dp button sits in the corner without making the header taller. */
  corner: { margin: -Space.md, marginVertical: -14 },
  waterButtons: { flexDirection: 'row', alignItems: 'center', gap: Space.xs, marginTop: 'auto' },
  waterAdd: { flex: 1, height: TouchTarget, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  thumb: { borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingVertical: Space.md,
    minHeight: TouchTarget + 12,
  },
});
