import type { WeightUnit, WorkoutDetail } from '@thrumwell/db';
import { paceMinPerKm, type PersonalRecord } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  ErrorState,
  ErrorToast,
  Icon,
  IconButton,
  LoadingState,
  StatRow,
  Surface,
  showToast,
} from '@/components/ui';
import { Splits } from '@/features/activity/overview';
import { dateLabel, todayLocal } from '@/features/food/format';
import { useSettings } from '@/features/settings/use-settings';
import { RecordBadges } from '@/features/workouts/components';
import {
  formatDuration,
  formatPace,
  formatWeight,
  INTENSITY_OPTIONS,
  isImportedWorkout,
  isTrackedWorkout,
  workoutTitle,
} from '@/features/workouts/format';
import { RouteMap } from '@/features/tracking/route-map';
import { useDeleteWorkout, useRecordsIn, useWorkout, useWorkoutRoute } from '@/features/workouts/queries';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

export default function WorkoutDetailScreen() {
  const { workoutId, saved } = useLocalSearchParams<{ workoutId: string; saved?: string }>();
  const workout = useWorkout(workoutId);
  const records = useRecordsIn(workoutId);
  const settings = useSettings();
  const remove = useDeleteWorkout();
  const [confirming, setConfirming] = useState(false);

  const w = workout.data;
  const imported = w ? isImportedWorkout(w) : false;
  const tracked = w ? isTrackedWorkout(w) : false;
  const distanceKm = w?.blocks[0]?.sets[0]?.distanceKm ?? null;
  const editable = !imported && !tracked;
  const route = useWorkoutRoute(workoutId, tracked);
  const edit = () =>
    w && router.push({ pathname: w.type === 'cardio' ? '/workout/cardio' : '/workout/strength', params: { id: w.id } });

  return (
    <ScreenContainer>
      <StackHeader
        title={w ? workoutTitle({ ...w, exerciseNames: w.blocks.map((b) => b.exercise.name) }) : 'Workout'}
        right={w && editable ? <IconButton icon="pencil-outline" label="Edit workout" onPress={edit} /> : null}
      />
      {workout.isError ? (
        <ErrorState title="Couldn't load this workout" />
      ) : workout.data === undefined || !settings.data || !records.data ? (
        <LoadingState />
      ) : !w ? (
        <ErrorState title="Workout not found" message="It may have been deleted." />
      ) : (
        <>
          {saved === '1' && Object.keys(records.data).length > 0 ? (
            <Surface muted style={styles.row}>
              <Icon name="trophy" color="warning" />
              <AppText variant="bodyStrong" style={styles.flex}>
                New personal record{Object.values(records.data).flat().length > 1 ? 's' : ''}!
              </AppText>
            </Surface>
          ) : null}
          {imported ? (
            <Surface muted style={styles.row}>
              <Icon name="heart-pulse" color="activity" />
              <AppText variant="bodySecondary" style={styles.flex}>
                From Health Connect. Edit it in the app that recorded it; changes arrive on the next sync.
              </AppText>
            </Surface>
          ) : null}
          {tracked ? (
            <Surface muted style={styles.row}>
              <Icon name="map-marker-path" color="coral" />
              <AppText variant="bodySecondary" style={styles.flex}>
                Tracked live with GPS. Its time and distance are as measured, so it can’t be edited — delete it if it’s wrong.
              </AppText>
            </Surface>
          ) : null}
          <AppText variant="bodySecondary">
            {dateLabel(w.localDate, todayLocal())} ·{' '}
            {new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </AppText>
          <StatRow
            items={[
              { label: 'Duration', value: formatDuration(w.durationMin), icon: 'timer-outline', color: 'activity' },
              { label: 'Burned (est.)', value: w.estCalories.toLocaleString('en-US'), unit: 'kcal', icon: 'fire', color: 'calories' },
            ]}
          />

          {route.data ? (
            <Surface style={styles.block}>
              <AppText variant="h3">Route</AppText>
              <RouteMap route={route.data} />
            </Surface>
          ) : null}
          {route.data && distanceKm ? <Splits route={route.data} distanceKm={distanceKm} /> : null}

          {w.type === 'cardio' ? (
            <CardioDetails w={w} />
          ) : (
            <StrengthDetails w={w} unit={settings.data.weightUnit} records={records.data} />
          )}

          {w.notes ? (
            <Surface>
              <AppText variant="label">Notes</AppText>
              <AppText variant="body">{w.notes}</AppText>
            </Surface>
          ) : null}
          <AppText variant="caption">
            {imported
              ? 'Calories come from Health Connect when recorded, otherwise a MET-based estimate. They are not added to your food budget.'
              : 'Calories burned are MET-based estimates and are not added to your food budget.'}
          </AppText>

          {!editable ? null : <Button label="Edit" icon="pencil-outline" variant="secondary" onPress={edit} fullWidth />}
          {w.type === 'strength' && w.blocks.some((b) => b.sets.length > 0) ? (
            <Button
              label="Save as routine"
              icon="clipboard-list-outline"
              variant="secondary"
              onPress={() => router.push({ pathname: '/workout/routine', params: { workoutId: w.id } })}
              fullWidth
            />
          ) : null}
          <Button
            label="Delete workout"
            icon="trash-can-outline"
            variant="danger"
            onPress={() => setConfirming(true)}
            fullWidth
          />
          {remove.isError ? <ErrorToast title="Couldn't delete the workout" /> : null}
          <ConfirmationDialog
            visible={confirming}
            title="Delete this workout?"
            message={
              imported
                ? "It's removed from Thrumwell only and won't be imported again. Health Connect keeps its copy."
                : "Its sets are removed too, and personal records are recalculated. This can't be undone."
            }
            confirmLabel="Delete"
            destructive
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              remove.mutate(w.id, {
                onSuccess: () => {
                  showToast({ type: 'success', text1: 'Workout deleted' });
                  goBackOr('/activity');
                },
              });
            }}
          />
        </>
      )}
    </ScreenContainer>
  );
}

function StrengthDetails({
  w,
  unit,
  records,
}: {
  w: WorkoutDetail;
  unit: WeightUnit;
  records: Record<string, PersonalRecord[]>;
}) {
  return (
    <>
      {w.blocks.map((b) => (
        <Surface key={b.exercise.id} style={styles.block}>
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens exercise history"
            onPress={() => router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: b.exercise.id } })}
            style={styles.row}>
            <AppText variant="h3" style={styles.flex}>
              {b.exercise.name}
            </AppText>
            <Icon name="chevron-right" color="textTertiary" size={20} />
          </Pressable>
          <RecordBadges records={records[b.exercise.id]} />
          {b.sets.map((s, i) => (
            <View key={s.id} style={styles.row}>
              <AppText variant="bodySecondary" numeric style={styles.setNo}>
                {i + 1}
              </AppText>
              <AppText variant="body" numeric style={styles.flex}>
                {s.reps} reps{s.weightKg ? ` × ${formatWeight(s.weightKg, unit)}` : ' · bodyweight'}
              </AppText>
              {s.restSec ? (
                <AppText variant="caption" numeric>
                  rest {s.restSec}s
                </AppText>
              ) : null}
            </View>
          ))}
        </Surface>
      ))}
    </>
  );
}

function CardioDetails({ w }: { w: WorkoutDetail }) {
  const b = w.blocks[0];
  const s = b?.sets[0];
  if (!b || !s) return null;
  const pace = formatPace(paceMinPerKm(w.durationMin ?? 0, s.distanceKm));
  const facts = [
    ['Intensity', INTENSITY_OPTIONS.find((o) => o.value === s.intensity)?.label ?? '—'],
    ['Distance', s.distanceKm ? `${s.distanceKm} km` : '—'],
    ['Pace', pace ?? '—'],
    ['Avg heart rate', s.avgHeartRate ? `${s.avgHeartRate} bpm` : '—'],
  ];
  return (
    <Surface style={styles.block}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens activity history"
        onPress={() => router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: b.exercise.id } })}
        style={styles.row}>
        <AppText variant="h3" style={styles.flex}>
          {b.exercise.name}
        </AppText>
        <Icon name="chevron-right" color="textTertiary" size={20} />
      </Pressable>
      {facts.map(([k, v]) => (
        <View key={k} style={styles.row} accessible accessibilityLabel={`${k}: ${v}`}>
          <AppText variant="bodySecondary" style={styles.flex}>
            {k}
          </AppText>
          <AppText variant="body" numeric>
            {v}
          </AppText>
        </View>
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  block: { gap: Space.sm },
  setNo: { width: 24 },
});
