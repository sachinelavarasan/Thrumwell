import { Tabs } from 'expo-router/js-tabs';
import { useReducedMotion } from 'react-native-reanimated';

import { TabBar, type TabMeta } from '@/components/layout/tab-bar';
import { useTheme } from '@/theme/theme-provider';

const TABS: Record<string, TabMeta> = {
  index: { title: 'Today', icon: 'home-outline' },
  food: { title: 'Food', icon: 'silverware-fork-knife' },
  activity: { title: 'Activity', icon: 'pulse' },
  progress: { title: 'Progress', icon: 'trending-up' },
  profile: { title: 'Profile', icon: 'account-outline' },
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
