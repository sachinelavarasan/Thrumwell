import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Radius, SheetShadow, Space } from '@/theme/tokens';

import { IconButton } from './icon-button';
import { Duration } from './motion';
import { AppText } from './text';

/** Let go past this, or flick faster than this, and the sheet closes. */
const CLOSE_DISTANCE = 110;
const CLOSE_SPEED = 900;

/** The sheet stays on the bottom edge and pads its content clear of the keyboard, so no page shows beneath it. */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const subs = [
      Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height)),
      Keyboard.addListener('keyboardDidHide', () => setHeight(0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return height;
}

/**
 * A panel that rises over the page for a short task. Closes with the button,
 * the back gesture, a tap outside, or by dragging its header down.
 */
export function BottomSheet({
  visible,
  title,
  onClose,
  tall,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Nearly full height, for lists and search. Otherwise it fits its content. */
  tall?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screen } = useWindowDimensions();
  const reduced = useReducedMotion();
  // Stays mounted while it slides away.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const keyboard = useKeyboardHeight();
  const shown = useSharedValue(0);
  const drag = useSharedValue(0);

  useEffect(() => {
    if (visible) drag.set(0);
    shown.set(withTiming(visible ? 1 : 0, { duration: Duration.content, easing: Easing.out(Easing.cubic) }));
    if (visible) return;
    const t = setTimeout(() => setMounted(false), Duration.content);
    return () => clearTimeout(t);
  }, [visible, shown, drag]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        // Down only, and past a tap's wobble, so the Close button still works.
        .activeOffsetY(8)
        .runOnJS(true)
        .withTestId('sheet-drag')
        .onUpdate((e) => drag.set(Math.max(0, e.translationY)))
        .onFinalize((e, ended) => {
          if (ended && (e.translationY > CLOSE_DISTANCE || e.velocityY > CLOSE_SPEED)) onClose();
          else drag.set(withTiming(0, { duration: Duration.control }));
        }),
    [drag, onClose],
  );

  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.value) * screen + drag.value }] }));
  const fade = useAnimatedStyle(() => ({ opacity: shown.value }));

  if (reduced ? !visible : !mounted) return null;
  const room = screen - insets.top - Space.xxl;
  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      {/* A Modal is its own window, so gestures need their own root in it. */}
      <GestureHandlerRootView style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, fade]}>
          <Pressable
            style={styles.fill}
            onPress={onClose}
            // The Close button says this to screen readers.
            accessible={false}
            importantForAccessibility="no"
          />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            SheetShadow,
            { backgroundColor: colors.background, paddingBottom: keyboard + insets.bottom + Space.lg, maxHeight: room },
            tall && { height: room },
            slide,
          ]}>
          <GestureDetector gesture={pan}>
            <View style={styles.head} collapsable={false}>
              <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
              <View style={styles.titleRow}>
                <AppText variant="h2" accessibilityRole="header" style={styles.fill}>
                  {title}
                </AppText>
                <IconButton icon="close" label="Close" onPress={onClose} filled />
              </View>
            </View>
          </GestureDetector>
          <View style={[styles.body, tall && styles.fill]}>{children}</View>
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  fill: { flex: 1 },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  head: { paddingTop: Space.md, paddingHorizontal: Space.xl, gap: Space.sm },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: Radius.pill },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  body: { flexShrink: 1, paddingHorizontal: Space.xl, paddingTop: Space.md, gap: Space.lg },
});
