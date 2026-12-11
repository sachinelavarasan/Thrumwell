import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';
import type { ColorToken } from '@/theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Circular progress toward a target with a custom center (ported from 1.x Ring). */
export function NutritionRing({
  value,
  target,
  color = 'calories',
  size = 160,
  stroke = 12,
  center,
  accessibilityLabel,
}: {
  value: number;
  target: number;
  color?: ColorToken;
  size?: number;
  stroke?: number;
  center?: ReactNode;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = target > 0 ? Math.min(Math.max(value / target, 0), 1) : 0;

  const anim = useSharedValue(0);
  useEffect(() => {
    anim.value = withTiming(progress, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [progress, anim]);
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - anim.value) }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: Math.round(target), now: Math.round(value) }}
      style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceMuted} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors[color]}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          animatedProps={arcProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        {center}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
