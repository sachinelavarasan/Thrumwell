import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  withDelay,
  withSequence,
  withTiming,
  type ExitAnimationsValues,
} from 'react-native-reanimated';

import { buzz, type Feedback } from '@/services/haptics';
import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space, type ColorToken } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

/** The same toast as in Kanakkukit: a small card that drops in, then folds into a circle and leaves upwards. */
export interface ToastOptions {
  type: Feedback;
  text1: string;
  text2?: string;
  action?: { label: string; onPress: () => void };
  visibilityTime?: number;
}
type ToastState = ToastOptions & { id: number };

const KIND: Record<Feedback, { icon: IconName; color: ColorToken }> = {
  success: { icon: 'check', color: 'positive' },
  error: { icon: 'close', color: 'negative' },
  info: { icon: 'information-variant', color: 'accent' },
};
/** Failures say what to do next, so they stay longer; an action needs time to reach. */
const showFor = (t: ToastOptions) => t.visibilityTime ?? (t.action ? 6000 : t.type === 'error' ? 4000 : 2000);

// One at a time: a new toast replaces the current one.
let current: ToastState | null = null;
let nextId = 1;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<(t: ToastState | null) => void>();

function emit(t: ToastState | null) {
  current = t;
  listeners.forEach((l) => l(t));
}

export function hideToast(): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  emit(null);
}

export function showToast(options: ToastOptions): void {
  if (hideTimer) clearTimeout(hideTimer);
  buzz(options.type);
  emit({ ...options, id: nextId++ });
  hideTimer = setTimeout(hideToast, showFor(options));
}

/** Shows an error toast when it appears: `{save.isError ? <ErrorToast … /> : null}`. */
export function ErrorToast({ title, message }: { title: string; message?: string }) {
  useEffect(() => showToast({ type: 'error', text1: title, text2: message }), [title, message]);
  return null;
}

const RADIUS = Radius.md;
const RISE = 40;
const reduceMotion = ReduceMotion.System;
const enter = { duration: 240, easing: Easing.out(Easing.cubic), reduceMotion };
const collapse = { duration: 220, easing: Easing.out(Easing.cubic), reduceMotion };
const pull = { duration: 240, easing: Easing.in(Easing.cubic), reduceMotion };

const entering = () => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateY: -24 }, { scale: 0.92 }] },
    animations: {
      opacity: withTiming(1, enter),
      transform: [{ translateY: withTiming(0, enter) }, { scale: withTiming(1, enter) }],
    },
  };
};

/** Rises while its width shrinks to its height, then the circle is pulled off the top. */
const exiting = (v: ExitAnimationsValues) => {
  'worklet';
  const { currentWidth: w, currentHeight: h, currentOriginX: x, currentOriginY: y } = v;
  const offScreen = y - v.currentGlobalOriginY - h * 2;
  return {
    initialValues: { originX: x, originY: y, width: w, borderRadius: RADIUS, opacity: 1, transform: [{ scale: 1 }] },
    animations: {
      width: withTiming(h, collapse),
      originX: withTiming(x + (w - h) / 2, collapse),
      borderRadius: withTiming(h / 2, collapse),
      originY: withSequence(withTiming(y - RISE, collapse), withTiming(offScreen, pull)),
      transform: [{ scale: withSequence(withTiming(0.72, collapse), withTiming(0.5, pull)) }],
      opacity: withDelay(collapse.duration + pull.duration - 90, withTiming(0, { duration: 90, reduceMotion })),
    },
  };
};

/** Mounted once, above everything but modal sheets. */
export function ToastHost() {
  const { colors } = useTheme();
  const [toast, setToast] = useState(current);
  useEffect(() => {
    listeners.add(setToast);
    return () => {
      listeners.delete(setToast);
    };
  }, []);
  const kind = toast ? KIND[toast.type] : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {toast && kind ? (
        <View pointerEvents="box-none" style={styles.slot}>
          <Animated.View
            key={toast.id}
            entering={entering}
            exiting={exiting}
            style={[styles.shell, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.text }]}>
            <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.card}>
              <View style={[styles.chip, { backgroundColor: `${colors[kind.color]}1F` }]}>
                <Icon name={kind.icon} size={16} color={kind.color} />
              </View>
              <View style={styles.texts}>
                <AppText variant="bodyStrong" numberOfLines={2}>
                  {toast.text1}
                </AppText>
                {toast.text2 ? (
                  <AppText variant="caption" numberOfLines={4}>
                    {toast.text2}
                  </AppText>
                ) : null}
              </View>
              {toast.action ? (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={12}
                  onPress={() => {
                    const { onPress } = toast.action!;
                    // A second tap while it leaves must not run it again.
                    if (current?.id !== toast.id) return;
                    hideToast();
                    onPress();
                  }}
                  style={[styles.action, { backgroundColor: colors.accentMuted }]}>
                  <AppText variant="bodyStrong" color="accent">
                    {toast.action.label}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', top: 60, left: 0, right: 0, alignItems: 'center' },
  // Draws the surface, so the exit can shrink its shape into a circle.
  shell: {
    maxWidth: '90%',
    overflow: 'hidden',
    borderWidth: Border.width,
    borderRadius: RADIUS,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 6,
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: Space.sm, paddingLeft: Space.sm, paddingRight: 14 },
  chip: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  texts: { flexShrink: 1 },
  action: { marginLeft: Space.xs, borderRadius: Radius.sm, paddingVertical: 6, paddingHorizontal: Space.md },
});
