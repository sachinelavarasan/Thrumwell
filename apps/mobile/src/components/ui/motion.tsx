/**
 * The app's few motion patterns, so timing feels the same everywhere. Motion
 * explains a change (what moved, grew or was picked); nothing loops or plays
 * for decoration. All of it is off when the phone is set to reduce motion.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppText, type AppTextProps } from './text';

export const Duration = {
  /** Press feedback. */
  press: 120,
  /** A control changing state. */
  control: 220,
  /** Content moving, growing or counting. */
  content: 360,
} as const;

const STAGGER = 55;

/** Section entrance: fades up a few points, one after the other. Plays once, when first shown. */
export function Reveal({ index = 0, children }: { index?: number; children: ReactNode }) {
  return (
    <Animated.View
      entering={FadeInDown.duration(Duration.content)
        .delay(Math.min(index, 6) * STAGGER)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 14 }] })}>
      {children}
    </Animated.View>
  );
}

/** Opens and closes by height, so what is below slides instead of jumping. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [mounted, setMounted] = useState(open);
  const [height, setHeight] = useState(0);
  const shown = useSharedValue(open ? 1 : 0);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    // Wait for the first measurement, or it would open to nothing and jump.
    if (open && height === 0) return;
    shown.value = withTiming(open ? 1 : 0, { duration: Duration.content, easing: Easing.out(Easing.cubic) });
    if (open) return;
    const t = setTimeout(() => {
      setMounted(false);
      setHeight(0);
    }, Duration.content);
    return () => clearTimeout(t);
  }, [open, height, shown]);

  const style = useAnimatedStyle(() => ({ height: height * shown.value, opacity: shown.value }));
  if (reduced) return open ? <>{children}</> : null;
  if (!mounted) return null;
  return (
    <Animated.View style={[styles.clip, style]} pointerEvents={open ? 'auto' : 'none'}>
      <View style={styles.measure} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Animated.View>
  );
}

/** A number that counts to its new value. Shows the first value at once. */
export function AnimatedNumber({
  value,
  format = (n) => String(Math.round(n)),
  ...text
}: Omit<AppTextProps, 'children'> & { value: number; format?: (n: number) => string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (reduced || from === value) {
      current.current = value;
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / Duration.content);
      const next = t < 1 ? from + (value - from) * (1 - (1 - t) ** 3) : value;
      current.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  return (
    <AppText numeric {...text}>
      {format(reduced ? value : shown)}
    </AppText>
  );
}

/** A bar that grows to its size and follows later changes. `size` is points for height, a 0–1 share for width. */
export function GrowBar({ size, axis = 'height', style }: { size: number; axis?: 'height' | 'width'; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const at = useSharedValue(reduced ? size : 0);
  useEffect(() => {
    at.value = withTiming(size, { duration: Duration.content, easing: Easing.out(Easing.cubic) });
  }, [size, at]);
  const grow = useAnimatedStyle(() => (axis === 'height' ? { height: at.value } : { width: `${at.value * 100}%` }));
  return <Animated.View style={[style, grow]} />;
}

/** A fill that fades between two colours when switched on or off. */
export function FadeFill({ on, from, to, style }: { on: boolean; from: string; to: string; style?: StyleProp<ViewStyle> }) {
  const at = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    at.value = withTiming(on ? 1 : 0, { duration: Duration.control });
  }, [on, at]);
  const fill = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(at.value, [0, 1], [from, to]) }));
  return <Animated.View style={[style, fill]} />;
}

/** A pressable that gives slightly under the finger. `outerStyle` places it; `style` paints it. */
export function PressableScale({
  outerStyle,
  style,
  children,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  outerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const down = useSharedValue(0);
  const scale = useAnimatedStyle(() => ({ transform: [{ scale: 1 - 0.035 * down.value }], opacity: 1 - 0.15 * down.value }));
  const to = (v: number) => {
    down.value = withTiming(v, { duration: Duration.press });
  };
  return (
    <Animated.View style={[outerStyle, scale]}>
      <Pressable {...rest} onPressIn={() => to(1)} onPressOut={() => to(0)} style={style}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  measure: { position: 'absolute', left: 0, right: 0, top: 0 },
});
