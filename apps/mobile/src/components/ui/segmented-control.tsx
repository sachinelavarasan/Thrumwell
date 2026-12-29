import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { Duration } from './motion';
import { AppText } from './text';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

/** One choice out of a few; the highlight slides to the new one. */
export function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  accessibilityLabel,
}: {
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (v: T) => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const index = options.findIndex((o) => o.value === value);
  const [width, setWidth] = useState(0);
  const position = useSharedValue(index);
  useEffect(() => {
    position.value = withTiming(index, { duration: Duration.control, easing: Easing.out(Easing.cubic) });
  }, [index, position]);
  const segment = Math.max(0, (width - Space.xs * (options.length + 1)) / options.length);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: position.value * (segment + Space.xs) }] }));
  // Until measured, the selected segment paints itself.
  const sliding = width > 0 && index >= 0;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
      {sliding ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.thumb, { width: segment, backgroundColor: colors.surface, borderColor: colors.border }, thumb]}
        />
      ) : null}
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(opt.value)}
            style={[styles.segment, selected && !sliding && { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <AppText variant={selected ? 'bodyStrong' : 'body'} color={selected ? 'text' : 'textSecondary'}>
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: Radius.md, padding: Space.xs, gap: Space.xs },
  thumb: {
    position: 'absolute',
    left: Space.xs,
    top: Space.xs,
    bottom: Space.xs,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
