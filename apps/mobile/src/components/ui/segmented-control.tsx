import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space, Typography } from '@/theme/tokens';

import { Duration } from './motion';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
}

/** Segments are equal unless a label is too long for its share; then each gets room by its length. */
const shares = (options: readonly { label: string }[]) => {
  const even = options.every((o) => o.label.length <= 10);
  return options.map((o) => (even ? 1 : o.label.length + 6));
};

/**
 * One choice out of a few, in a capsule. The highlight stretches towards the new
 * choice and settles on it. `tabs` is for switching a whole page: solid green,
 * like the picked day. Everywhere else the highlight is soft, so it never
 * competes with the screen's main button.
 */
export function SegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  accessibilityLabel,
  variant = 'choice',
}: {
  value: T;
  options: readonly SegmentOption<T>[];
  onChange: (v: T) => void;
  accessibilityLabel: string;
  variant?: 'tabs' | 'choice';
}) {
  const { colors, ink, card } = useTheme();
  const tabs = variant === 'tabs';
  const fill = tabs ? colors.accent : colors.accentMuted;
  const index = options.findIndex((o) => o.value === value);
  const [width, setWidth] = useState(0);
  const flex = shares(options);
  const total = flex.reduce((n, f) => n + f, 0);
  const room = Math.max(0, width - Space.xs * (options.length + 1));
  const size = (room * (flex[index] ?? 0)) / total;
  const left = flex.slice(0, Math.max(0, index)).reduce((n, f) => n + (room * f) / total + Space.xs, 0);
  const start = useSharedValue(left);
  const end = useSharedValue(left + size);
  const placed = useRef(false);
  const from = useRef(left);
  useEffect(() => {
    // The first measurement puts the highlight in place; only a new choice slides it.
    if (placed.current) {
      // The edge in front arrives first, the one behind catches up.
      const right = left > from.current;
      const ease = Easing.out(Easing.cubic);
      start.set(withTiming(left, { duration: right ? Duration.content : Duration.control, easing: ease }));
      end.set(withTiming(left + size, { duration: right ? Duration.control : Duration.content, easing: ease }));
    } else {
      start.set(left);
      end.set(left + size);
    }
    from.current = left;
    placed.current = room > 0;
  }, [left, size, room, start, end]);
  const thumb = useAnimatedStyle(() => ({ width: end.value - start.value, transform: [{ translateX: start.value }] }));
  // Until measured, the selected segment paints itself.
  const sliding = width > 0 && index >= 0;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2 * Border.width)}
      style={[styles.track, { backgroundColor: colors.surface, borderColor: colors.border }, tabs && { boxShadow: card.boxShadow }]}>
      {sliding ? (
        <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: fill }, thumb]} />
      ) : null}
      {options.map((opt, i) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={String(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(opt.value)}
            hitSlop={{ top: Space.xs, bottom: Space.xs }}
            style={({ pressed }) => [
              styles.segment,
              { flex: flex[i], opacity: pressed && !selected ? 0.5 : 1 },
              selected && !sliding && { backgroundColor: fill },
            ]}>
            <SegmentLabel label={opt.label} selected={selected} from={ink.textSecondary} to={tabs ? ink.onAccent : ink.accent} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Fades between its two colours as the highlight passes. One weight, so words don't shift. */
function SegmentLabel({ label, selected, from, to }: { label: string; selected: boolean; from: string; to: string }) {
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.set(withTiming(selected ? 1 : 0, { duration: Duration.control }));
  }, [selected, on]);
  const color = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [from, to]) }));
  return (
    <Animated.Text numberOfLines={1} adjustsFontSizeToFit style={[Typography.bodyStrong, styles.label, color]}>
      {label}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: Radius.pill, borderWidth: Border.width, padding: Space.xs, gap: Space.xs },
  thumb: {
    position: 'absolute',
    left: Space.xs,
    top: Space.xs,
    bottom: Space.xs,
    borderRadius: Radius.pill,
  },
  segment: {
    paddingHorizontal: Space.sm,
    minHeight: 42,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
});
