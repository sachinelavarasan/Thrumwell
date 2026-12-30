import { Tabs } from 'expo-router/js-tabs';
import { useReducedMotion } from 'react-native-reanimated';

import { TabBar, type TabMeta } from '@/components/layout/tab-bar';
import { useTheme } from '@/theme/theme-provider';

const TABS: Record<string, TabMeta> = {
  index: { title: 'Today', icon: 'home-outline', iconActive: 'home' },
  food: { title: 'Food', icon: 'silverware-fork-knife', iconActive: 'silverware-fork-knife' },
  activity: { title: 'Activity', icon: 'run', iconActive: 'run-fast' },
  progress: { title: 'Progress', icon: 'chart-line', iconActive: 'chart-line' },
  profile: { title: 'Profile', icon: 'account-outline', iconActive: 'account' },
};

export default function TabsLayout() {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} meta={TABS} />}
      screenOptions={{
        headerShown: false,
        animation: reduced ? 'none' : 'fade',
        sceneStyle: { backgroundColor: colors.background },
      }}>
      {Object.entries(TABS).map(([name, t]) => (
        <Tabs.Screen key={name} name={name} options={{ title: t.title }} />
      ))}
    </Tabs>
  );
}
