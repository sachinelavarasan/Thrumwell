import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppText, Duration, FadeFill, NutritionRing } from '@/components/ui';
import { dateLabel, formatKcal } from '@/features/food/format';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { shiftWeek } from './dates';

export interface WeekDay {
  localDate: string;
  calories: number;
  /** That day's own calorie target; 0 without a goal, or when it isn't known. */
  target: number;
}

/** Sideways travel that turns the week. */
const TURN = 48;
const RING = 34;
/** White around the ring, so it stands clear of the selected day's green. */
const RIM = 3;

/**
 * Seven days across the full width. Each ring is what was eaten against that
 * day's target. Tap a day to open it; swipe for the week before or after.
 */
export function WeekStrip({
  days,
  selected,
  today,
  onSelect,
}: {
  days: readonly WeekDay[];
  selected: string;
  today: string;
  onSelect: (localDate: string) => void;
}) {
  const { colors } = useTheme();
  const shift = useSharedValue(0);
  const swipe = useMemo(
    () =>
      Gesture.Pan()
        // Sideways only, so the page still scrolls from here.
        .activeOffsetX([-14, 14])
        .failOffsetY([-12, 12])
        .runOnJS(true)
        .withTestId('week-swipe')
        // Follows at a distance: a hint that it turns, not a free scroll.
        .onUpdate((e) => shift.set(e.translationX * 0.35))
        .onFinalize((e, ended) => {
          shift.set(withTiming(0, { duration: Duration.control }));
          if (!ended || Math.abs(e.translationX) < TURN) return;
          const next = shiftWeek(selected, e.translationX > 0 ? -1 : 1, today);
          if (next !== selected) onSelect(next);
        }),
    [shift, selected, today, onSelect],
  );
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }] }));

  return (
    <GestureDetector gesture={swipe}>
      <Animated.View style={[styles.week, slide]}>
        {days.map((d) => {
          const on = d.localDate === selected;
          const over = d.target > 0 && d.calories > d.target;
          return (
            <Pressable
              key={d.localDate}
              accessibilityRole="button"
              accessibilityLabel={`${dateLabel(d.localDate, today)}, ${d.calories > 0 ? formatKcal(d.calories) : 'nothing logged'}`}
              accessibilityState={{ selected: on }}
              onPress={() => onSelect(d.localDate)}
              style={({ pressed }) => [styles.day, { opacity: pressed ? 0.6 : 1 }]}>
              <FadeFill on={on} from={colors.background} to={colors.accent} style={styles.pill} />
              <AppText variant="caption" color={on ? 'onAccent' : d.localDate === today ? 'accent' : 'textSecondary'} maxFontSizeMultiplier={1.3}>
                {new Date(`${d.localDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })}
              </AppText>
              <View style={[styles.disc, { backgroundColor: colors.surface }]}>
                <NutritionRing
                  value={d.target > 0 ? d.calories : d.calories > 0 ? 1 : 0}
                  target={d.target > 0 ? d.target : 1}
                  // Food but no known target: a grey ring, so it doesn't read as a target met.
                  color={over ? 'warning' : d.target > 0 ? 'accent' : 'textTertiary'}
                  size={RING}
                  stroke={3}
                  center={
                    <AppText variant="h3" numeric maxFontSizeMultiplier={1.2}>
                      {Number(d.localDate.slice(8))}
                    </AppText>
                  }
                />
              </View>
            </Pressable>
          );
        })}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row' },
  day: { flex: 1, alignItems: 'center', gap: Space.xs + 2, paddingTop: Space.sm, paddingBottom: Space.xs + 1 },
  pill: { position: 'absolute', top: 0, bottom: 0, width: RING + RIM * 2 + 8, borderRadius: Radius.pill },
  disc: { borderRadius: Radius.pill, padding: RIM },
});
