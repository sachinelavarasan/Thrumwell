import { ROUTINE_LIMITS, STARTER_ROUTINES, type RoutineExercise, type RoutineItem } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  ErrorState,
  ErrorToast,
  IconButton,
  InputField,
  LoadingState,
  Stepper,
  Surface,
  showToast,
} from '@/components/ui';
import { useRepositories } from '@/database/context';
import { ExercisePicker } from '@/features/workouts/components';
import { draftKey } from '@/features/workouts/format';
import { itemsFromWorkout, newRoutineItem } from '@/features/workouts/live';
import { useWorkout } from '@/features/workouts/queries';
import { useDeleteRoutine, useRoutine, useSaveRoutine } from '@/features/workouts/routine-queries';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

const REST_STEP = 15;
type Row = RoutineExercise & { key: string };
const text = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

/** Make or edit a routine: empty, from a ready-made one (`starter`), or from a finished workout (`workoutId`). */
export default function RoutineScreen() {
  const params = useLocalSearchParams<{ id?: string; starter?: string; workoutId?: string }>();
  const id = text(params.id);
  const workoutId = text(params.workoutId);
  const repos = useRepositories();
  const routine = useRoutine(id ?? '');
  const workout = useWorkout(workoutId ?? '');
  const starter = STARTER_ROUTINES.find((s) => s.slug === params.starter);
  const loading = (id && routine.data === undefined) || (workoutId && workout.data === undefined);
  const missing = (id && !routine.data) || (workoutId && !workout.data);

  return (
    <ScreenContainer>
      <StackHeader title={id ? 'Edit routine' : 'New routine'} />
      {routine.isError || workout.isError ? (
        <ErrorState />
      ) : loading ? (
        <LoadingState />
      ) : missing ? (
        <ErrorState title={id ? 'Routine not found' : 'Workout not found'} message="It may have been deleted." />
      ) : (
        <RoutineForm
          id={id}
          initialName={routine.data?.name ?? workout.data?.title ?? starter?.name ?? ''}
          initialItems={
            routine.data?.items ??
            (workout.data ? itemsFromWorkout(workout.data) : starter ? repos.routines.resolve(starter.items) : [])
          }
        />
      )}
    </ScreenContainer>
  );
}

function RoutineForm({ id, initialName, initialItems }: { id?: string; initialName: string; initialItems: RoutineExercise[] }) {
  const save = useSaveRoutine();
  const remove = useDeleteRoutine();
  const [name, setName] = useState(initialName);
  const [rows, setRows] = useState<Row[]>(() => initialItems.map((i) => ({ ...i, key: draftKey() })));
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const change = (key: string, patch: Partial<RoutineItem>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (index: number, by: 1 | -1) =>
    setRows((rs) => {
      const next = [...rs];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row!);
      return next;
    });
  const done = () => goBackOr('/workout/routines');
  const submit = () => {
    setSubmitted(true);
    if (!name.trim() || rows.length === 0) return;
    // From a workout there is no list behind this screen, so show the routine in it.
    save.mutate({ id, input: { name, items: rows } }, {
      onSuccess: () => {
        showToast({ type: 'success', text1: 'Routine saved' });
        if (id) done();
        else router.dismissTo('/workout/routines');
      },
    });
  };

  return (
    <>
      <InputField
        label="Name"
        value={name}
        onChangeText={setName}
        maxLength={80}
        placeholder="e.g. Push day"
        error={submitted && !name.trim() ? 'Enter a name' : undefined}
      />
      {rows.map((r, i) => {
        const label = r.exercise.name;
        return (
          <Surface key={r.key} style={styles.block}>
            <View style={styles.row}>
              <AppText variant="h3" style={styles.flex}>
                {label}
              </AppText>
              {i > 0 ? <IconButton icon="arrow-up" label={`Move ${label} up`} onPress={() => move(i, -1)} /> : null}
              {i < rows.length - 1 ? <IconButton icon="arrow-down" label={`Move ${label} down`} onPress={() => move(i, 1)} /> : null}
              <IconButton icon="close" label={`Remove ${label}`} onPress={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} />
            </View>
            <View style={styles.row}>
              <Field title="Sets">
                <Stepper label={`${label} sets`} value={r.sets} {...ROUTINE_LIMITS.sets} onChange={(sets) => change(r.key, { sets })} />
              </Field>
              <Field title="Rest (seconds)">
                <Stepper
                  label={`${label} rest`}
                  value={r.restSec}
                  step={REST_STEP}
                  {...ROUTINE_LIMITS.restSec}
                  onChange={(restSec) => change(r.key, { restSec })}
                />
              </Field>
            </View>
            <View style={styles.row}>
              <Field title="Reps from">
                <Stepper
                  label={`${label} lowest reps`}
                  value={r.repsMin}
                  {...ROUTINE_LIMITS.reps}
                  onChange={(repsMin) => change(r.key, { repsMin, repsMax: Math.max(repsMin, r.repsMax) })}
                />
              </Field>
              <Field title="Reps to">
                <Stepper
                  label={`${label} highest reps`}
                  value={r.repsMax}
                  {...ROUTINE_LIMITS.reps}
                  onChange={(repsMax) => change(r.key, { repsMax, repsMin: Math.min(repsMax, r.repsMin) })}
                />
              </Field>
            </View>
          </Surface>
        );
      })}
      {rows.length < ROUTINE_LIMITS.exercises ? (
        <Button label="Add exercise" icon="plus" variant="secondary" onPress={() => setPicking(true)} fullWidth />
      ) : null}
      {submitted && rows.length === 0 ? (
        <AppText variant="bodySecondary" color="negative">
          Add at least one exercise.
        </AppText>
      ) : null}
      {save.isError ? <ErrorToast title="Couldn't save the routine" message="Nothing was saved. Try again." /> : null}
      {remove.isError ? <ErrorToast title="Couldn't delete the routine" /> : null}
      <Button label="Save routine" onPress={submit} loading={save.isPending} fullWidth />
      {id ? (
        <>
          <AppText variant="caption">Changes apply the next time you start it. Workouts you’ve already done stay as they are.</AppText>
          <Button label="Delete routine" icon="trash-can-outline" variant="danger" onPress={() => setConfirming(true)} fullWidth />
          <ConfirmationDialog
            visible={confirming}
            title="Delete this routine?"
            message="Workouts you did with it are kept."
            confirmLabel="Delete"
            destructive
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              remove.mutate(id, {
                onSuccess: () => {
                  showToast({ type: 'success', text1: 'Routine deleted' });
                  done();
                },
              });
            }}
          />
        </>
      ) : null}
      <ExercisePicker
        visible={picking}
        kind="strength"
        onClose={() => setPicking(false)}
        onPick={(e) => {
          setPicking(false);
          setRows((rs) => [...rs, { ...newRoutineItem(e), key: draftKey() }]);
        }}
      />
    </>
  );
}

function Field({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="caption">{title}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  field: { flex: 1, gap: Space.xs },
});
