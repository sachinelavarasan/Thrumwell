import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { AppText, BRAND_MARK_RATIO, BrandMark } from '@/components/ui';
import { ThemeProvider, useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

/**
 * App start. Android's own splash shows the logo as a pale outline; `Launch`
 * takes over in the same spot and grows the real logo into it, then uncovers
 * the app. The app loads underneath meanwhile. Plays on a fresh start only.
 */

/** Must equal `imageWidth` of expo-splash-screen in app.json, or the logo jumps. */
const MARK_WIDTH = 120;
/**
 * How long Android's splash takes to fade. It fades slowly at first, which hides
 * the ~100 ms Android needs to draw the first screen; shorter fades show black there.
 */
const FADE = 500;
/** The leaves start once the splash is thin enough to see them. */
const HANDOVER = 350;
const GROW = 460;
const LEAF_DELAY = 300;
const WORDS_DELAY = 620;
const WORDS = 320;
const BEAT_DELAY = 920;
const BEAT = 360;
/** The logo is complete: the app may be shown from here on. */
const INTRO = BEAT_DELAY + BEAT;
const LEAVE = 240;

let ready = false;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Keeps Android's splash up until `appReady`. Call once, before the first render. */
export function holdSplash() {
  void SplashScreen.preventAutoHideAsync();
  SplashScreen.setOptions({ duration: FADE });
}

/** There is something to show (a screen, the lock, an error): the splash may go. */
export function appReady() {
  ready = true;
  listeners.forEach((fn) => fn());
  hideSplash();
}

/**
 * React is done a moment before Android has drawn the result. Dismissing the
 * splash in between flashes the empty (black in dark mode) window, so wait two frames.
 */
function hideSplash(then?: () => void) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      void SplashScreen.hideAsync();
      then?.();
    }),
  );
}

/** Covers the app at start. With reduce motion on there is no animation, just Android's splash. */
export function Launch() {
  const reduced = useReducedMotion();
  const [done, setDone] = useState(false);
  if (reduced || done) return null;
  return (
    <ThemeProvider>
      <LaunchLogo onDone={() => setDone(true)} />
    </ThemeProvider>
  );
}

function LaunchLogo({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const isReady = useSyncExternalStore(subscribe, () => ready);
  const [played, setPlayed] = useState(false);
  const leaving = isReady && played;

  const stem = useSharedValue(0);
  const leaf = useSharedValue(0);
  const words = useSharedValue(0);
  const beat = useSharedValue(0);
  const leave = useSharedValue(0);

  useEffect(() => {
    let stopped = false;
    let t: ReturnType<typeof setTimeout> | undefined;
    const grow = { duration: GROW, easing: Easing.out(Easing.back(1.2)) };
    hideSplash(() => {
      if (stopped) return;
      stem.value = withDelay(HANDOVER, withTiming(1, grow));
      leaf.value = withDelay(HANDOVER + LEAF_DELAY, withTiming(1, grow));
      words.value = withDelay(HANDOVER + WORDS_DELAY, withTiming(1, { duration: WORDS, easing: Easing.out(Easing.cubic) }));
      beat.value = withDelay(HANDOVER + BEAT_DELAY, withTiming(1, { duration: BEAT, easing: Easing.linear }));
      t = setTimeout(() => setPlayed(true), HANDOVER + INTRO);
    });
    return () => {
      stopped = true;
      clearTimeout(t);
    };
  }, [stem, leaf, words, beat]);

  useEffect(() => {
    if (!leaving) return;
    leave.value = withTiming(1, { duration: LEAVE, easing: Easing.in(Easing.cubic) });
    const t = setTimeout(onDone, LEAVE);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onDone only closes the overlay
  }, [leaving, leave]);

  const cover = useAnimatedStyle(() => ({ opacity: 1 - leave.value }));
  // Makes room for the name, gives one soft beat, and comes slightly closer on the way out.
  const logo = useAnimatedStyle(() => ({
    transform: [
      { translateY: -Space.xxxl * words.value },
      { scale: 1 + 0.05 * Math.sin(Math.PI * beat.value) + 0.08 * leave.value },
    ],
  }));
  const stemStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, stem.value * 4),
    transform: [{ rotate: `${(1 - stem.value) * 24}deg` }, { scale: stem.value }],
  }));
  const leafStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, leaf.value * 4),
    transform: [{ rotate: `${(1 - leaf.value) * 40}deg` }, { scale: leaf.value }],
  }));
  const wordsStyle = useAnimatedStyle(() => ({ opacity: words.value, transform: [{ translateY: 14 * (1 - words.value) }] }));

  return (
    <Animated.View
      testID="launch"
      pointerEvents={leaving ? 'none' : 'auto'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.cover, { backgroundColor: colors.background }, cover]}>
      <Animated.View style={[styles.mark, logo]}>
        <BrandMark width={MARK_WIDTH} color="accentMuted" />
        <Animated.View style={[styles.part, styles.stem, stemStyle]}>
          <BrandMark width={MARK_WIDTH} part="stem" />
        </Animated.View>
        <Animated.View style={[styles.part, styles.leaf, leafStyle]}>
          <BrandMark width={MARK_WIDTH} part="crossbar" />
        </Animated.View>
        <View style={styles.words}>
          <Animated.View style={[styles.lines, wordsStyle]}>
            <AppText variant="display" allowFontScaling={false}>
              Thrumwell
            </AppText>
            <AppText variant="body" color="textSecondary" allowFontScaling={false}>
              Your health, in rhythm
            </AppText>
          </Animated.View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  // Only the mark takes up space, so it sits dead centre like the one in Android's splash.
  mark: { width: MARK_WIDTH, height: MARK_WIDTH * BRAND_MARK_RATIO },
  part: { position: 'absolute', left: 0, top: 0 },
  // Each leaf grows from where it is attached: the foot of the T, and the joint of its two leaves.
  stem: { transformOrigin: ['23%', '100%', 0] },
  leaf: { transformOrigin: ['60%', '36%', 0] },
  words: { position: 'absolute', top: '100%', left: -120, right: -120, paddingTop: Space.xl },
  lines: { alignItems: 'center', gap: Space.xs },
});
