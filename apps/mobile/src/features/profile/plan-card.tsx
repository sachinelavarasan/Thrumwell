import type { AppSettings, Goal } from '@thrumwell/db';
import type { DayKind } from '@thrumwell/nutrition-core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, LinearTransition } from 'react-native-reanimated';

import {
  AnimatedNumber,
  AppText,
  BentoGrid,
  Collapse,
  Duration,
  FadeFill,
  Icon,
  PressableScale,
  SegmentedControl,
  ToggleRow,
} from '@/components/ui';
import { todayLocal } from '@/features/food/format';
import { activeDayTypes, goalForDate } from '@/features/goals/day-targets';
import { SourceBadge } from '@/features/goals/targets-editor';
import { useToggleTrainingDay, useUpdateSetting } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken } from '@/theme/tokens';

import { formatInt } from './labels';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const DAY_OPTIONS = [
  { value: 'workout', label: 'Workout day' },
  { value: 'rest', label: 'Rest day' },
] as const satisfies readonly { value: DayKind; label: string }[];

/** The day's calories, what they are made of, and which days are workout days. Sits straight on the page. */
export function DailyPlan({ goal, settings }: { goal: Goal; settings: AppSettings }) {
  const { colors } = useTheme();
  const update = useUpdateSetting();
  const toggleDay = useToggleTrainingDay();
  const [picked, setPicked] = useState<DayKind | null>(null);
  const { matchWorkoutDays: on, trainingDays, weekStartsOn } = settings;
  const types = activeDayTypes(goal, settings);
  // Opens on the kind of day it is today.
  const kind = types ? (picked ?? goalForDate(goal, settings, todayLocal()).kind ?? 'workout') : null;
  const target = types && kind ? { ...goal, ...types[kind] } : goal;

  const macros: { label: string; grams: number; kcal: number; color: ColorToken }[] = [
    { label: 'Protein', grams: target.proteinTargetG, kcal: target.proteinTargetG * 4, color: 'protein' },
    { label: 'Carbs', grams: target.carbsTargetG, kcal: target.carbsTargetG * 4, color: 'carbs' },
    { label: 'Fat', grams: target.fatTargetG, kcal: target.fatTargetG * 9, color: 'fat' },
  ];
  const macroKcal = macros.reduce((n, m) => n + m.kcal, 0);
  const per = kind === 'workout' ? 'kcal on workout days' : kind === 'rest' ? 'kcal on rest days' : 'kcal a day';

  return (
    <View style={styles.plan}>
      {kind ? <SegmentedControl accessibilityLabel="Day type" value={kind} options={DAY_OPTIONS} onChange={setPicked} /> : null}

      <View>
        <View accessible accessibilityLabel={`${formatInt(target.calorieTarget)} ${per}`}>
          <AnimatedNumber variant="hero" value={target.calorieTarget} format={formatInt} />
          <AppText variant="body" color="textSecondary">
            {per}
          </AppText>
        </View>
        <View style={styles.source}>
          <SourceBadge source={goal.targetsSource} />
        </View>
      </View>

      <View style={styles.block}>
        {macroKcal > 0 ? (
          <View style={styles.bar} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {macros
              .filter((m) => m.kcal > 0)
              .map((m) => (
                <Animated.View
                  key={m.label}
                  layout={LinearTransition.duration(Duration.content).easing(Easing.out(Easing.cubic))}
                  style={[styles.segment, { flex: m.kcal, backgroundColor: colors[m.color] }]}
                />
              ))}
          </View>
        ) : null}
        <BentoGrid columns={4}>
          {macros.map((m) => (
            <Amount key={m.label} {...m} />
          ))}
          {goal.fiberTargetG > 0 ? <Amount label="Fiber" grams={goal.fiberTargetG} color="fiber" /> : null}
        </BentoGrid>
      </View>

      <View style={[styles.block, styles.week, { borderTopColor: colors.border }]}>
        <ToggleRow
          label="Match my workouts"
          hint="More carbs on days you train, fewer on rest days."
          value={on}
          onChange={(value) => update.mutate({ key: 'matchWorkoutDays', value })}
        />
        <Collapse open={on}>
          <View style={styles.block}>
            <View style={styles.days}>
              {WEEKDAYS.map((_, i) => (i + weekStartsOn) % 7).map((day) => (
                <DayPill key={day} day={day} selected={trainingDays.includes(day)} onPress={() => toggleDay.mutate(day)} />
              ))}
            </View>
            <AppText variant="caption" numeric>
              {types
                ? `Tap a day to switch it. Averages ${formatInt(types.averageKcal)} kcal a day; the days you pick set the target, not the workouts you log.`
                : whyNoDayTypes(trainingDays.length)}
            </AppText>
          </View>
        </Collapse>
      </View>
    </View>
  );
}

/** One nutrient's daily amount; the dot ties it to its part of the bar. */
function Amount({ label, grams, color }: { label: string; grams: number; color: ColorToken }) {
  const { colors } = useTheme();
  return (
    <View style={styles.amount} accessible accessibilityLabel={`${label} target: ${grams} g`}>
      <View style={styles.name}>
        <View style={[styles.dot, { backgroundColor: colors[color] }]} />
        <AppText variant="bodySecondary" style={styles.flex} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View style={styles.grams}>
        <AnimatedNumber variant="h2" value={grams} />
        <AppText variant="bodySecondary">g</AppText>
      </View>
    </View>
  );
}

function whyNoDayTypes(days: number): string {
  if (days === 0) return 'Pick the days you usually train.';
  if (days === 7) return 'With a workout every day, your target stays the same all week.';
  return 'Your calorie target is too low to take more off rest days, so every day stays the same.';
}

/** Shape as well as colour: a dumbbell for workout days, a sofa for rest days. */
function DayPill({ day, selected, onPress }: { day: number; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const color: ColorToken = selected ? 'onAccent' : 'textSecondary';
  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={WEEKDAYS[day]}
      accessibilityHint="Workout day"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      outerStyle={styles.flex}
      style={styles.pill}>
      <FadeFill on={selected} from={colors.surfaceMuted} to={colors.accent} style={StyleSheet.absoluteFill} />
      <AppText variant="bodyStrong" color={color}>
        {WEEKDAYS[day]!.charAt(0)}
      </AppText>
      <Icon name={selected ? 'dumbbell' : 'sofa-outline'} size={16} color={color} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  plan: { gap: Space.xl },
  source: { position: 'absolute', right: 0, top: Space.sm },
  block: { gap: Space.lg },
  amount: { flexGrow: 1, gap: Space.xs },
  name: { flexDirection: 'row', alignItems: 'center', gap: Space.xs + 2 },
  dot: { width: 10, height: 10, borderRadius: Radius.pill },
  bar: { flexDirection: 'row', gap: 3, height: 14 },
  segment: { borderRadius: Space.xs },
  week: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Space.lg },
  days: { flexDirection: 'row', gap: Space.xs + 2 },
  grams: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  pill: {
    height: 72,
    overflow: 'hidden',
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.xs,
  },
});
