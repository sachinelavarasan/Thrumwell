import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { useTheme } from '@/theme/theme-provider';
import { Radius, type ColorToken } from '@/theme/tokens';

/**
 * Horizontal progress toward a target; the fill grows in, then eases to each new value.
 * Overshoot is clamped visually; the caller decides how to word "over target".
 */
export function ProgressBar({
  value,
  target,
  color = 'accent',
  track = 'surfaceMuted',
  height = 6,
  accessibilityLabel,
}: {
  value: number;
  target: number;
  color?: ColorToken;
  track?: ColorToken;
  height?: number;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const ratio = target > 0 ? Math.min(Math.max(value / target, 0), 1) : 0;
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(reduced ? ratio : 0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: ratio,
      duration: reduced ? 0 : 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [ratio, progress, reduced]);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: Math.round(target), now: Math.round(value) }}
      style={[styles.track, { height, backgroundColor: colors[track] }]}>
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: colors[color], width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', borderRadius: Radius.pill, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
});
