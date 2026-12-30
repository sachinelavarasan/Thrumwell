import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { Button, ErrorState, LoadingState, SegmentedControl } from '@/components/ui';
import { todayLocal } from '@/features/food/format';
import { useGoal, useProfile } from '@/features/profile/queries';
import { MeasurementsSection, OverviewSection, WeightSection } from '@/features/progress/sections';
import { useSettings } from '@/features/settings/use-settings';

type Section = 'overview' | 'weight' | 'measurements';
const SECTIONS: { value: Section; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'weight', label: 'Weight' },
  { value: 'measurements', label: 'Measurements' },
];
const isSection = (v: unknown): v is Section => SECTIONS.some((s) => s.value === v);

export default function ProgressScreen() {
  const today = todayLocal();
  const settings = useSettings();
  const profile = useProfile();
  const goal = useGoal();
  // This screen's own params: the global router isn't ready when the app opens straight on a link.
  const navigation = useNavigation<{ setParams: (p: { tab?: string }) => void }>();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [section, setSection] = useState<Section>(isSection(tab) ? tab : 'overview');
  const [seen, setSeen] = useState(tab);
  if (tab !== seen) {
    setSeen(tab);
    if (isSection(tab)) setSection(tab);
  }
  useEffect(() => {
    if (tab) navigation.setParams({ tab: undefined });
  }, [navigation, tab]);

  const failed = settings.isError || profile.isError || goal.isError;
  const ready = settings.data && profile.data !== undefined && goal.data !== undefined;

  return (
    <ScreenContainer page={section}>
      <ScreenHeader
        title="Progress"
        right={
          section === 'measurements' ? (
            <Button
              label="Measure"
              icon="plus"
              accessibilityHint="Log your body measurements"
              onPress={() => router.push('/measurements/log')}
            />
          ) : (
            <Button label="Log weight" icon="plus" onPress={() => router.push('/weight/log')} />
          )
        }
      />
      <SegmentedControl variant="tabs" value={section} options={SECTIONS} onChange={setSection} accessibilityLabel="Progress section" />
      {failed ? (
        <ErrorState title="Couldn't load your progress" message="Your data is safe on this device. Try again." />
      ) : !ready ? (
        <LoadingState />
      ) : section === 'overview' ? (
        <OverviewSection today={today} settings={settings.data!} goal={goal.data ?? null} onWeight={() => setSection('weight')} />
      ) : section === 'weight' ? (
        <WeightSection today={today} unit={settings.data!.weightUnit} goal={goal.data ?? null} profile={profile.data ?? null} />
      ) : (
        <MeasurementsSection unit={settings.data!.heightUnit} />
      )}
    </ScreenContainer>
  );
}
