import { router, useLocalSearchParams } from 'expo-router';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, ListRow, Surface } from '@/components/ui';

/** Chooser for Today's "Log workout" quick action. */
export default function NewWorkoutScreen() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const go = (kind: 'strength' | 'cardio') => router.replace({ pathname: `/workout/${kind}`, params: date ? { date } : {} });
  return (
    <ScreenContainer ripple>
      <StackHeader title="Log workout" />
      <Surface padded={false}>
        <ListRow
          icon="dumbbell"
          iconColor="activity"
          title="Strength"
          subtitle="Exercises, sets, reps and weight"
          onPress={() => go('strength')}
        />
        <ListRow
          icon="run"
          iconColor="activity"
          title="Cardio"
          subtitle="Walking, running, cycling, sports…"
          onPress={() => go('cardio')}
        />
        <ListRow
          icon="clipboard-list-outline"
          iconColor="activity"
          title="Routines"
          subtitle="Start a planned workout with a rest timer"
          onPress={() => router.replace('/workout/routines')}
          last
        />
      </Surface>
      <AppText variant="caption">Calories burned are estimated on this device and never added to your food budget.</AppText>
    </ScreenContainer>
  );
}
