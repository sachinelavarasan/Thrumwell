import type { WeightUnit, WorkoutDetail } from '@thrumwell/db';
import { estimateStrengthCalories } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, DateSelector, ErrorState, IconButton, InputField, LoadingState, Surface } from '@/components/ui';
import { useRepositories } from '@/database/context';
import { dateLabel, eatenAtFor, parsePositive, shiftDate, todayLocal } from '@/features/food/format';
import { useSettings } from '@/features/settings/use-settings';
import { ExercisePicker } from '@/features/workouts/components';
import { blocksFromWorkout, draftToSets, emptySet, newBlock, type DraftBlock } from '@/features/workouts/format';
import { useSaveStrength, useWorkout } from '@/features/workouts/queries';
import { useCurrentWeightKg } from '@/features/profile/queries';
import { goBackOr } from '@/lib/navigation';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default function StrengthWorkoutScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : undefined;
  const settings = useSettings();
  const weight = useCurrentWeightKg();
  const existing = useWorkout(id ?? '');
  const loading = !settings.data || weight.data === undefined || (id != null && existing.data === undefined);
  const today = todayLocal();
  const initialDate = isDate(params.date) && params.date <= today ? params.date : today;

  return (
    <ScreenContainer>
      <StackHeader title={id ? 'Edit strength workout' : 'Strength workout'} />
      {loading ? (
        <LoadingState />
      ) : id && (!existing.data || existing.data.type !== 'strength') ? (
        <ErrorState title="Workout not found" message="It may have been deleted." />
      ) : (
        <StrengthForm
          unit={settings.data!.weightUnit}
          bodyweightKg={weight.data!}
          existing={id ? existing.data! : null}
          initialDate={existing.data?.localDate ?? initialDate}
        />
      )}
    </ScreenContainer>
  );
}

function SetInput({
  label,
  value,
  onChange,
  width,
}: {
  label: string;
  value: string;
  onChange: (t: string) => void;
  width: number;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
      selectTextOnFocus
      placeholder="—"
      placeholderTextColor={colors.textTertiary}
      selectionColor={colors.accent}
      style={[styles.setInput, { width, color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
    />
  );
}

function StrengthForm({
  unit,
  bodyweightKg,
  existing,
  initialDate,
}: {
  unit: WeightUnit;
  bodyweightKg: number;
  existing: WorkoutDetail | null;
  initialDate: string;
}) {
  const today = todayLocal();
  const { workouts } = useRepositories();
  const save = useSaveStrength();
  const [date, setDate] = useState(initialDate);
  const [blocks, setBlocks] = useState<DraftBlock[]>(() => (existing ? blocksFromWorkout(existing, unit) : []));
  const [title, setTitle] = useState(existing?.title ?? '');
  const [duration, setDuration] = useState(existing?.durationMin ? String(existing.durationMin) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [picking, setPicking] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const parsed = draftToSets(blocks, unit);
  const durationMin = duration.trim() === '' ? null : parsePositive(duration);
  const durationError =
    duration.trim() !== '' && (durationMin == null || durationMin > 1440 || !Number.isInteger(durationMin))
      ? 'Enter whole minutes (1–1440)'
      : undefined;
  const estimate = estimateStrengthCalories(
    parsed.exercises.map((e) => ({ sets: e.sets.map((s) => ({ reps: s.reps ?? 0, weightKg: s.weightKg ?? 0 })) })),
    bodyweightKg,
    durationMin,
  );
  const hasErrors = Object.keys(parsed.errors).length > 0 || durationError != null;
  const formError = submitted && parsed.setCount === 0 ? 'Add an exercise with at least one set of reps.' : null;

  const updateBlock = (key: string, fn: (b: DraftBlock) => DraftBlock) =>
    setBlocks((bs) => bs.map((b) => (b.key === key ? fn(b) : b)));
  const updateSet = (blockKey: string, setKey: string, field: 'reps' | 'weight' | 'rest', value: string) =>
    updateBlock(blockKey, (b) => ({ ...b, sets: b.sets.map((s) => (s.key === setKey ? { ...s, [field]: value } : s)) }));

  const submit = () => {
    setSubmitted(true);
    if (hasErrors || parsed.setCount === 0) return;
    const startedAt = existing && existing.localDate === date ? existing.startedAt : eatenAtFor(date);
    save.mutate(
      {
        id: existing?.id,
        input: { startedAt, title, durationMin, notes, exercises: parsed.exercises, bodyweightKg },
      },
      {
        onSuccess: (id) => {
          if (existing) goBackOr({ pathname: '/workout/[workoutId]', params: { workoutId: id } });
          else router.replace({ pathname: '/workout/[workoutId]', params: { workoutId: id, saved: '1' } });
        },
      },
    );
  };

  return (
    <>
      <DateSelector
        label={dateLabel(date, today)}
        onPrevious={() => setDate((d) => shiftDate(d, -1))}
        onNext={() => setDate((d) => shiftDate(d, 1))}
        canGoNext={date < today}
      />

      {blocks.map((b) => (
        <Surface key={b.key} style={styles.block}>
          <View style={styles.blockHeader}>
            <AppText variant="h3" style={styles.flex}>
              {b.name}
            </AppText>
            <IconButton
              icon="close"
              label={`Remove ${b.name}`}
              onPress={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))}
            />
          </View>
          <View style={styles.setRow}>
            <AppText variant="caption" style={styles.setLabel}>
              Set
            </AppText>
            <AppText variant="caption" style={styles.colReps}>
              Reps
            </AppText>
            <AppText variant="caption" style={styles.colWeight}>
              {unit}
            </AppText>
            <AppText variant="caption" style={styles.colRest}>
              Rest s
            </AppText>
          </View>
          {b.sets.map((s, i) => (
            <View key={s.key}>
              <View style={styles.setRow}>
                <AppText variant="bodyStrong" numeric style={styles.setLabel}>
                  {i + 1}
                </AppText>
                <SetInput
                  label={`${b.name} set ${i + 1} reps`}
                  value={s.reps}
                  onChange={(t) => updateSet(b.key, s.key, 'reps', t)}
                  width={64}
                />
                <SetInput
                  label={`${b.name} set ${i + 1} weight (${unit})`}
                  value={s.weight}
                  onChange={(t) => updateSet(b.key, s.key, 'weight', t)}
                  width={84}
                />
                <SetInput
                  label={`${b.name} set ${i + 1} rest (seconds)`}
                  value={s.rest}
                  onChange={(t) => updateSet(b.key, s.key, 'rest', t)}
                  width={64}
                />
                {b.sets.length > 1 ? (
                  <IconButton
                    icon="minus-circle-outline"
                    label={`Remove ${b.name} set ${i + 1}`}
                    color="textSecondary"
                    onPress={() => updateBlock(b.key, (x) => ({ ...x, sets: x.sets.filter((y) => y.key !== s.key) }))}
                  />
                ) : null}
              </View>
              {submitted && parsed.errors[s.key] ? (
                <AppText variant="caption" color="negative">
                  Set {i + 1}: {parsed.errors[s.key]}
                </AppText>
              ) : null}
            </View>
          ))}
          <Button
            label="Add set"
            icon="plus"
            variant="ghost"
            onPress={() =>
              updateBlock(b.key, (x) => {
                const last = x.sets[x.sets.length - 1];
                return {
                  ...x,
                  sets: [...x.sets, emptySet(last ? { reps: last.reps, weight: last.weight, rest: last.rest } : {})],
                };
              })
            }
          />
        </Surface>
      ))}

      <Button label="Add exercise" icon="plus" variant="secondary" onPress={() => setPicking(true)} fullWidth />
      <AppText variant="caption">Leave weight empty for bodyweight exercises. Blank sets are ignored.</AppText>

      <InputField
        label="Duration (optional)"
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        suffix="min"
        error={durationError}
      />
      <InputField label="Title (optional)" value={title} onChangeText={setTitle} maxLength={80} placeholder="e.g. Push day" />
      <InputField label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} multiline />

      <Surface muted>
        <AppText variant="bodyStrong" accessibilityLabel={`Estimated ${estimate.kcal} kilocalories burned`}>
          ≈ {estimate.kcal.toLocaleString('en-US')} kcal (estimate)
        </AppText>
        <AppText variant="caption">
          Based on {Math.round(bodyweightKg * 10) / 10} kg body weight, your sets and{' '}
          {durationMin ? 'the duration' : 'about 3 min per set'}. This isn’t added to your food budget.
        </AppText>
      </Surface>

      {formError ? (
        <AppText variant="bodySecondary" color="negative">
          {formError}
        </AppText>
      ) : null}
      {save.isError ? <ErrorState title="Couldn't save the workout" message="Nothing was saved. Try again." /> : null}
      <Button label={existing ? 'Save changes' : 'Save workout'} onPress={submit} loading={save.isPending} fullWidth />

      <ExercisePicker
        visible={picking}
        kind="strength"
        onClose={() => setPicking(false)}
        onPick={(e) => {
          setPicking(false);
          setBlocks((bs) => [...bs, newBlock(e, workouts.lastSets(e.id, existing?.id), unit)]);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: Space.sm },
  blockHeader: { flexDirection: 'row', alignItems: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  setLabel: { width: 28 },
  colReps: { width: 64 },
  colWeight: { width: 84 },
  colRest: { width: 64 },
  setInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Space.sm,
    textAlign: 'center',
    fontSize: 16,
  },
});
