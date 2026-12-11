import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { createContext, useContext, useEffect, useState, type ComponentProps, type RefObject } from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { FontFamily, Space, TouchTarget } from '@/theme/tokens';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface TabMeta {
  title: string;
  icon: IconName;
  iconActive: IconName;
}

/** The navigator state the bar needs; bridged out of `<Tabs tabBar>` (see `TabBarBridge`). */
export type TabBarNav = Pick<BottomTabBarProps, 'state' | 'navigation'>;

const ICON_SIZE = 22;
/** Pill height: one comfortable touch row plus vertical padding (token-derived, not device-specific). */
const BAR_HEIGHT = TouchTarget + Space.lg;
/** Widest the pill grows on tablets / landscape; it stays centred. */
const BAR_MAX_WIDTH = 440;
/** Android < 12 can't blur cheaply: use a denser tint instead. */
const CAN_BLUR = Platform.OS !== 'android' || Number(Platform.Version) >= 31;

/**
 * Bottom space a tab screen needs so its last content can scroll clear of the
 * floating bar. 0 outside the tab navigator (stack screens, tests).
 */
export const TabBarInsetContext = createContext(0);
export const useTabBarInset = () => useContext(TabBarInsetContext);

/** Distance from the screen bottom to the bar's bottom edge: the safe-area inset plus a small gap. */
function useBarOffset(): number {
  return useSafeAreaInsets().bottom + Space.sm;
}

export function useGlassTabBarSpace(): number {
  return useBarOffset() + BAR_HEIGHT + Space.md;
}

function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hide = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subs = [Keyboard.addListener(show, () => setVisible(true)), Keyboard.addListener(hide, () => setVisible(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return visible;
}

/**
 * Rendered as `<Tabs tabBar>`: draws nothing, only hands the navigator state
 * to the layout so the glass bar can live outside the blur target (Android
 * native blur needs the blurred content and the BlurView to be siblings).
 * Navigator state/navigation objects are stable between changes, so this
 * only updates the layout when the active tab actually changes.
 */
export function TabBarBridge({ state, navigation, onChange }: BottomTabBarProps & { onChange: (nav: TabBarNav) => void }) {
  useEffect(() => onChange({ state, navigation }), [state, navigation, onChange]);
  return null;
}

/**
 * Floating "liquid glass" navigation: a centred, fully rounded pill of frosted
 * dark glass above the bottom safe-area inset. Content scrolls underneath and
 * shows through the blur. Active tab: white icon + label on a soft glass
 * capsule that fades/scales in; inactive tabs are muted grey. Hidden while the
 * keyboard is open. Same events and accessibility as the stock bar.
 */
export function GlassTabBar({
  nav,
  meta,
  blurTarget,
}: {
  nav: TabBarNav | null;
  meta: Record<string, TabMeta>;
  blurTarget: RefObject<View | null>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useBarOffset();
  const keyboard = useKeyboardVisible();
  if (!nav || keyboard) return null;
  const { state, navigation } = nav;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom, paddingLeft: Space.lg + insets.left, paddingRight: Space.lg + insets.right }]}>
      <View style={[styles.shadow, { borderColor: colors.glassBorder }]}>
        <BlurView
          tint="dark"
          intensity={50}
          blurMethod="dimezisBlurViewSdk31Plus"
          blurTarget={blurTarget}
          style={StyleSheet.absoluteFill}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: CAN_BLUR ? colors.glass : colors.glassFallback }]} />
        <View accessibilityRole="tablist" style={styles.row}>
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const m = meta[route.name];
            const title = m?.title ?? route.name;
            const onPress = () => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            };
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={title}
                accessibilityState={{ selected: focused }}
                onPress={onPress}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                style={styles.item}>
                <ActiveCapsule focused={focused} color={colors.glassHighlight} />
                {m ? (
                  <MaterialCommunityIcons
                    name={focused ? m.iconActive : m.icon}
                    size={ICON_SIZE}
                    color={focused ? colors.text : colors.textTertiary}
                  />
                ) : null}
                <AppText
                  variant="caption"
                  color={focused ? 'text' : 'textTertiary'}
                  numberOfLines={1}
                  style={[styles.label, focused && styles.labelActive]}>
                  {title}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** Soft highlight behind the active tab; fades and settles in on change. */
function ActiveCapsule({ focused, color }: { focused: boolean; color: string }) {
  const [progress] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    Animated.timing(progress, { toValue: focused ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [focused, progress]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.capsule,
        {
          backgroundColor: color,
          opacity: progress,
          transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  shadow: {
    width: '100%',
    maxWidth: BAR_MAX_WIDTH,
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: Space.xs + 2 },
  item: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 2, marginVertical: Space.xs + 2 },
  capsule: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: TouchTarget },
  label: { fontSize: 11, lineHeight: 14 },
  labelActive: { fontFamily: FontFamily.semiBold },
});
