import { STARTER_ROUTINES, type Routine } from '@thrumwell/db';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, IconButton, ListRow, LoadingState, SectionHeader, Surface } from '@/components/ui';
import { useRepositories } from '@/database/context';
import { dateLabel, todayLocal } from '@/features/food/format';
import { LiveWorkoutCard, useStartWorkout } from '@/features/workouts/live-card';
import { planText } from '@/features/workouts/live';
import { useRoutines, useStoreLive } from '@/features/workouts/routine-queries';
import { cancelRestOver } from '@/services/notifications/rest-timer';
import { Space } from '@/theme/tokens';

export default function RoutinesScreen() {
  const repos = useRepositories();
  const routines = useRoutines();
  const storeLive = useStoreLive();
  const { start, dialog } = useStartWorkout(() => {
    void cancelRestOver();
    storeLive(null);
  });
  const names = new Set((routines.data ?? []).map((r) => r.name.toLowerCase()));
  const starters = STARTER_ROUTINES.filter((s) => !names.has(s.name.toLowerCase()));

  return (
    <ScreenContainer>
      <StackHeader
        title="Routines"
        right={<IconButton icon="plus" label="New routine" onPress={() => router.push('/workout/routine')} />}
      />
      {routines.isError ? (
        <ErrorState title="Couldn't load your routines" />
      ) : !routines.data ? (
        <LoadingState />
      ) : (
        <>
          <LiveWorkoutCard />
          {routines.data.length > 0 ? (
            <View style={styles.list}>
              {routines.data.map((r) => (
                <RoutineCard key={r.id} routine={r} onStart={() => start(r.id)} />
              ))}
            </View>
          ) : (
            <AppText variant="bodySecondary">
              Plan your exercises, sets and rest once, then start from the plan. Pick one below to adjust and save, or make your own.
            </AppText>
          )}
          {starters.length > 0 ? (
            <View>
              <SectionHeader title="Ready-made" />
              <Surface padded={false}>
                {starters.map((s, i) => (
                  <ListRow
                    key={s.slug}
                    icon="clipboard-list-outline"
                    iconColor="activity"
                    title={s.name}
                    subtitle={repos.routines
                      .resolve(s.items)
                      .map((x) => x.exercise.name)
                      .join(', ')}
                    onPress={() => router.push({ pathname: '/workout/routine', params: { starter: s.slug } })}
                    last={i === starters.length - 1}
                  />
                ))}
              </Surface>
            </View>
          ) : null}
          <Button label="Start without a routine" icon="play" variant="secondary" onPress={() => start(null)} fullWidth />
        </>
      )}
      {dialog}
    </ScreenContainer>
  );
}

function RoutineCard({ routine, onStart }: { routine: Routine; onStart: () => void }) {
  return (
    <Surface style={styles.card}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <AppText variant="h3">{routine.name}</AppText>
          <AppText variant="caption">
            {routine.lastUsedAt ? `Last done: ${dateLabel(todayLocal(routine.lastUsedAt))}` : 'Not done yet'}
          </AppText>
        </View>
        <IconButton
          icon="pencil-outline"
          label={`Edit ${routine.name}`}
          onPress={() => router.push({ pathname: '/workout/routine', params: { id: routine.id } })}
        />
      </View>
      {routine.items.map((i, n) => (
        <View key={n}>
          <AppText variant="body">{i.exercise.name}</AppText>
          <AppText variant="bodySecondary" numeric>
            {planText(i)}
          </AppText>
        </View>
      ))}
      <Button label={`Start ${routine.name}`} icon="play" onPress={onStart} disabled={routine.items.length === 0} fullWidth />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: Space.lg },
  card: { gap: Space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
