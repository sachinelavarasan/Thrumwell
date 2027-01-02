import { router } from 'expo-router';
import { useState } from 'react';

import { ConfirmationDialog, ListRow, Surface } from '@/components/ui';

import { useLiveWorkout } from './routine-queries';

const resume = () => router.push({ pathname: '/workout/strength', params: { live: '1' } });

/** Back to the unfinished workout; nothing when there is none. */
export function LiveWorkoutCard() {
  const live = useLiveWorkout().data;
  if (!live) return null;
  const sets = live.blocks.flatMap((b) => b.sets);
  return (
    <Surface padded={false}>
      <ListRow
        icon="timer-outline"
        iconColor="activity"
        title="Resume workout"
        subtitle={`${live.title || 'Strength workout'} · ${sets.filter((s) => s.done).length} of ${sets.length} sets done`}
        onPress={resume}
        last
      />
    </Surface>
  );
}

/** Starts a workout, asking first when that would replace an unfinished one. */
export function useStartWorkout(discard: () => void) {
  const live = useLiveWorkout().data;
  const [pending, setPending] = useState<string | null>(null);
  const go = (routineId: string | null) =>
    router.push({ pathname: '/workout/strength', params: routineId ? { routineId } : { live: 'new' } });
  const start = (routineId: string | null) => (live ? setPending(routineId ?? '') : go(routineId));
  const dialog = (
    <ConfirmationDialog
      visible={pending !== null}
      title="Discard the unfinished workout?"
      message={`${live?.title || 'A strength workout'} isn’t finished. Starting another one discards it.`}
      confirmLabel="Discard and start"
      cancelLabel="Keep it"
      destructive
      onCancel={() => setPending(null)}
      onConfirm={() => {
        discard();
        setPending(null);
        go(pending || null);
      }}
    />
  );
  return { start, dialog };
}
