import { BlurTargetView } from 'expo-blur';
import { Tabs } from 'expo-router/js-tabs';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import {
  GlassTabBar,
  TabBarBridge,
  TabBarInsetContext,
  useGlassTabBarSpace,
  type TabBarNav,
  type TabMeta,
} from '@/components/layout/glass-tab-bar';
import { useTheme } from '@/theme/theme-provider';

const TABS: Record<string, TabMeta> = {
  index: { title: 'Today', icon: 'home-outline', iconActive: 'home' },
  food: { title: 'Food', icon: 'food-apple-outline', iconActive: 'food-apple' },
  activity: { title: 'Activity', icon: 'run', iconActive: 'run-fast' },
  progress: { title: 'Progress', icon: 'chart-line', iconActive: 'chart-line' },
  profile: { title: 'Profile', icon: 'account-circle-outline', iconActive: 'account-circle' },
};

/**
 * Tab screens render inside a blur target; the floating glass bar is drawn as
 * a sibling on top so the native blur can sample the content behind it.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const space = useGlassTabBarSpace();
  const target = useRef<View>(null);
  const [nav, setNav] = useState<TabBarNav | null>(null);

  return (
    <TabBarInsetContext.Provider value={space}>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <BlurTargetView ref={target} style={styles.root}>
          <Tabs tabBar={(props) => <TabBarBridge {...props} onChange={setNav} />} screenOptions={{ headerShown: false, animation: reduced ? 'none' : 'fade', sceneStyle: { backgroundColor: colors.background } }}>
            {Object.entries(TABS).map(([name, t]) => (
              <Tabs.Screen key={name} name={name} options={{ title: t.title }} />
            ))}
          </Tabs>
        </BlurTargetView>
        <GlassTabBar nav={nav} meta={TABS} blurTarget={target} />
      </View>
    </TabBarInsetContext.Provider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
