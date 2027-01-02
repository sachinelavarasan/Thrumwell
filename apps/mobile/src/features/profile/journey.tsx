import type { Goal, WeightUnit } from '@thrumwell/db';
import { goalProgress, weightFromKg, type GoalType } from '@thrumwell/nutrition-core';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { AppText, Icon, PressableScale, Surface } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const HEADLINE: Record<GoalType, string> = { cut: 'Losing weight', maintain: 'Maintaining weight', bulk: 'Gaining weight' };

/** "3.4 kg to go", or "Goal reached" at or past the target. Null when there is no weight to aim for. */
export function weightToGo(goal: Pick<Goal, 'goalType' | 'targetWeightKg'>, currentKg: number, unit: WeightUnit): string | null {
  if (goal.targetWeightKg == null || goal.goalType === 'maintain') return null;
  const left = goal.goalType === 'cut' ? currentKg - goal.targetWeightKg : goal.targetWeightKg - currentKg;
  const shown = weightFromKg(Math.max(0, left), unit);
  return shown > 0 ? `${shown} ${unit} to go` : 'Goal reached';
}

/** Start → now → goal on one line. `currentKg` is the trend, as on the Progress tab. */
export function Journey({
  goal,
  currentKg,
  unit,
  onPress,
}: {
  goal: Goal;
  currentKg: number;
  unit: WeightUnit;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const show = (kg: number) => `${weightFromKg(kg, unit)} ${unit}`;
  const toGo = weightToGo(goal, currentKg, unit);
  const progress = toGo === null ? null : goalProgress({ startKg: goal.startWeightKg, currentKg, targetKg: goal.targetWeightKg });
  const points =
    progress === null
      ? []
      : [
          { label: 'Start', value: show(goal.startWeightKg!) },
          { label: 'Now', value: show(currentKg) },
          { label: 'Goal', value: show(goal.targetWeightKg!) },
        ];
  const headline = HEADLINE[goal.goalType];

  // Travels from the start to where you are now; later changes move from the last position.
  const at = useSharedValue(0);
  useEffect(() => {
    at.value = withDelay(180, withTiming(progress ?? 0, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [progress, at]);
  const fill = useAnimatedStyle(() => ({ width: `${at.value * 100}%` }));
  const marker = useAnimatedStyle(() => ({ left: `${at.value * 100}%` }));
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={[headline, toGo, ...points.map((p) => `${p.label} ${p.value}`)].filter(Boolean).join(', ')}
      accessibilityHint="Opens your goal and targets"
      onPress={onPress}>
      <Surface style={styles.card}>
        <View style={styles.head}>
          <AppText variant="h3" style={styles.flex}>
            {headline}
          </AppText>
          {toGo ? (
            <AppText variant="bodySecondary" numeric>
              {toGo}
            </AppText>
          ) : null}
          <Icon name="chevron-right" color="textTertiary" size={18} />
        </View>
        {progress !== null ? (
          <>
            <View style={styles.points}>
              {points.map((p, i) => (
                <View key={p.label} style={styles.flex}>
                  <AppText variant="bodySecondary" align={ALIGN[i]}>
                    {p.label}
                  </AppText>
                  <AppText variant="h2" numeric align={ALIGN[i]} numberOfLines={1} adjustsFontSizeToFit>
                    {p.value}
                  </AppText>
                </View>
              ))}
            </View>
            <View style={styles.trackArea}>
              <View style={[styles.track, { backgroundColor: colors.accentMuted }]} />
              <Animated.View style={[styles.track, { backgroundColor: colors.accent }, fill]} />
              {/* Inset by the marker's width so it stays on the line at both ends. */}
              <View style={styles.markerArea}>
                <Animated.View style={[styles.marker, { backgroundColor: colors.accent, borderColor: colors.surface }, marker]} />
              </View>
            </View>
          </>
        ) : null}
      </Surface>
    </PressableScale>
  );
}

const ALIGN = ['left', 'center', 'right'] as const;
const MARKER = 20;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  trackArea: { height: MARKER, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, width: '100%', height: 6, borderRadius: Radius.pill },
  markerArea: { height: MARKER, marginRight: MARKER },
  marker: { position: 'absolute', width: MARKER, height: MARKER, borderRadius: Radius.pill, borderWidth: 4 },
  points: { flexDirection: 'row' },
});
