import { router } from 'expo-router';
import { useState } from 'react';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { IconButton, LogoTile, SegmentedControl } from '@/components/ui';
import { MonthSection, TodaySection, WeekSection } from '@/features/activity/sections';

const SECTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

export default function ActivityScreen() {
  const [section, setSection] = useState<Section>('today');
  return (
    <ScreenContainer page={section}>
      <ScreenHeader
        title="Activity"
        right={
          <>
            <IconButton icon="book-open-outline" label="Exercise library" onPress={() => router.push('/exercise')} />
            <LogoTile />
          </>
        }
      />
      <SegmentedControl value={section} options={SECTIONS} onChange={setSection} accessibilityLabel="Activity period" />
      {section === 'today' ? <TodaySection /> : section === 'week' ? <WeekSection /> : <MonthSection />}
    </ScreenContainer>
  );
}
