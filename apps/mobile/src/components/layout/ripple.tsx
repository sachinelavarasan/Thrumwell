/**
 * Opens and closes a screen as a circle, as in Kanakkukit: it grows from the
 * tap that opened it and closes back into it. Used through
 * `<ScreenContainer ripple>`; the route needs `RIPPLE_ROUTE`, so the screen
 * underneath stays visible around the circle.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Keyboard, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type WithTimingConfig,
} from 'react-native-reanimated';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { goBackOr, setCloser } from '@/lib/navigation';
import { useTheme } from '@/theme/theme-provider';

/** See-through and without its own animation: the circle does it. */
export const RIPPLE_ROUTE = {
  presentation: 'transparentModal',
  animation: 'none',
  contentStyle: { backgroundColor: 'transparent' },
} as const;

/** Long enough to close a sheet first, short enough that a widget tap doesn't pick up an old touch. */
const FRESH_MS = 1500;
let last: { x: number; y: number; at: number } | null = null;

/** On the app's root view: remembers where the screen was last touched. */
export function trackTouch(e: GestureResponderEvent): void {
  last = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at: Date.now() };
}
const recentTouch = () => (last && Date.now() - last.at < FRESH_MS ? last : null);

// Reanimated reads this setting only at app start, so follow it here.
let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then(
  (on) => {
    reduceMotion = on;
  },
  () => {},
);
AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
  reduceMotion = on;
});

const OPEN_MS = 600;
const CLOSE_MS = 500;
/** Never 0: the content is scaled by the inverse. */
const CLOSED = 0.001;
const timing = (duration: number): WithTimingConfig => ({
  duration,
  easing: Easing.bezier(0.65, 0, 0.35, 1),
  reduceMotion: ReduceMotion.Never,
});

export function RippleScreen({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { width, height } = useSafeAreaFrame();
  const insets = useSafeAreaInsets();
  const [animateIn] = useState(() => !reduceMotion);
  const [origin] = useState(recentTouch);
  const opened = useRef(false);
  const closing = useRef(false);
  const scale = useSharedValue(animateIn ? CLOSED : 1);

  /** On the first layout, so the circle never opens on nothing. */
  const open = () => {
    if (!animateIn || opened.current || closing.current) return;
    opened.current = true;
    scale.set(withTiming(1, timing(OPEN_MS)));
  };

  useFocusEffect(
    useCallback(() => {
      // Back from a screen that replaced the closing one: start afresh.
      closing.current = false;
      setCloser((then) => {
        if (closing.current) return;
        closing.current = true;
        Keyboard.dismiss();
        if (reduceMotion) return then();
        scale.set(
          withTiming(CLOSED, timing(CLOSE_MS), (finished) => {
            // Unmounting cancels it, so it can't pop another screen.
            if (finished) scheduleOnRN(then);
          }),
        );
      });
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        goBackOr('/');
        return true;
      });
      return () => {
        setCloser(null);
        back.remove();
      };
    }, [scale]),
  );

  // Without a tap (the widget, a screen reader): from the centre. Clamped for a rotation.
  const x = Math.min(origin?.x ?? width / 2, width);
  const y = Math.min(origin?.y ?? height / 2, height);
  const radius = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) + 1;

  // The content is scaled back by the inverse around the same point, so it stays still.
  // Only transforms change. Insets are plain padding: a SafeAreaView would lay out again on every frame.
  const circle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const content = useAnimatedStyle(() => ({ transform: [{ scale: 1 / scale.get() }] }));

  return (
    <View style={styles.root}>
      <Animated.View
        style={[
          styles.circle,
          { left: x - radius, top: y - radius, width: radius * 2, height: radius * 2, borderRadius: radius },
          circle,
        ]}>
        <Animated.View
          onLayout={open}
          style={[
            styles.content,
            {
              left: radius - x,
              top: radius - y,
              width,
              height,
              transformOrigin: [x, y, 0],
              paddingTop: insets.top,
              backgroundColor: colors.background,
            },
            content,
          ]}>
          {children}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  circle: { position: 'absolute', overflow: 'hidden' },
  content: { position: 'absolute' },
});
