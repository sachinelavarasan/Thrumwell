import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Animated, Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { FontFamily, Radius, Space, TouchTarget } from '@/theme/tokens';

export interface TabMeta {
  title: string;
  icon: IconName;
}

/** Keeps the tabs within thumb reach on tablets and in landscape. */
const ROW_MAX_WIDTH = 520;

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
 * Fixed bottom navigation: a full-width bar with the current tab's icon on a
 * soft green tile. Screens end above it, so nothing scrolls underneath. Hidden
 * while the keyboard is open. Same events and accessibility as the stock bar.
 */
export function TabBar({ state, navigation, meta }: BottomTabBarProps & { meta: Record<string, TabMeta> }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  if (keyboard) return null;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          paddingBottom: insets.bottom + Space.xs,
          paddingLeft: insets.left + Space.sm,
          paddingRight: insets.right + Space.sm,
        },
      ]}>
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
              <View style={styles.icon}>
                <ActiveTile focused={focused} color={colors.accentMuted} />
                {m ? <Icon name={m.icon} size={24} color={focused ? 'accent' : 'textSecondary'} /> : null}
              </View>
              <AppText
                variant="caption"
                color={focused ? 'accent' : 'textSecondary'}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={focused && styles.labelActive}>
                {title}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Soft tile behind the current tab; fades and settles in on change. */
function ActiveTile({ focused, color }: { focused: boolean; color: string }) {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    Animated.timing(progress, { toValue: focused ? 1 : 0, duration: reduced ? 0 : 180, useNativeDriver: true }).start();
  }, [focused, progress, reduced]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.tile,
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
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Space.xs + 2, alignItems: 'center' },
  row: { flexDirection: 'row', width: '100%', maxWidth: ROW_MAX_WIDTH },
  item: { flex: 1, minHeight: TouchTarget + Space.sm, alignItems: 'center', justifyContent: 'center', gap: Space.xs },
  icon: { width: TouchTarget, height: 32, alignItems: 'center', justifyContent: 'center' },
  tile: { ...StyleSheet.absoluteFill, borderRadius: Radius.md },
  labelActive: { fontFamily: FontFamily.bold },
});
