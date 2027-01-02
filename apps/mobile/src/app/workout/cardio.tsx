import type { CardioIntensity, ExerciseRecord, WorkoutDetail } from '@thrumwell/db';
import { estimateCardioCalories, isCardioActivity, paceMinPerKm } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ErrorState,
  ErrorToast,
  InputField,
  ListRow,
  LoadingState,
  SegmentedControl,
  Surface,
  showToast,
} from '@/components/ui';
import { DateSelector } from '@/features/calendar/date-selector';
import { eatenAtFor, todayLocal } from '@/features/food/format';
import { ExercisePicker } from '@/features/workouts/components';
import { formatPace, INTENSITY_OPTIONS } from '@/features/workouts/format';
import { useExercise, useSaveCardio, useWorkout } from '@/features/workouts/queries';
import { useCurrentWeightKg } from '@/features/profile/queries';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

const DEFAULT_ACTIVITY = 'ex:walking';
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default function CardioWorkoutScreen() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : undefined;
  const weight = useCurrentWeightKg();
  const existing = useWorkout(id ?? '');
  const defaultExercise = useExercise(DEFAULT_ACTIVITY);
  const loading = weight.data === undefined || defaultExercise.data === undefined || (id != null && existing.data === undefined);
  const today = todayLocal();
  const initialDate = isDate(params.date) && params.date <= today ? params.date : today;

  return (
    <ScreenContainer>
      <StackHeader title={id ? 'Edit cardio' : 'Cardio'} />
      {loading ? (
        <LoadingState />
      ) : id && (!existing.data || existing.data.type !== 'cardio') ? (
        <ErrorState title="Workout not found" message="It may have been deleted." />
      ) : (
        <CardioForm
          bodyweightKg={weight.data!}
          existing={id ? existing.data! : null}
          defaultExercise={defaultExercise.data ?? null}
          initialDate={existing.data?.localDate ?? initialDate}
        />
      )}
    </ScreenContainer>
  );
}

const parse = (t: string): number | null | 'invalid' => {
  const s = t.trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : 'invalid';
};

function CardioForm({
  bodyweightKg,
  existing,
  defaultExercise,
  initialDate,
}: {
  bodyweightKg: number;
  existing: WorkoutDetail | null;
  defaultExercise: ExerciseRecord | null;
  initialDate: string;
}) {
  const save = useSaveCardio();
  const block = existing?.blocks[0];
  const row = block?.sets[0];
  const [date, setDate] = useState(initialDate);
  const [exercise, setExercise] = useState<{ id: string; name: string; metKey: string | null } | null>(
    block?.exercise ?? defaultExercise,
  );
  const [intensity, setIntensity] = useState<CardioIntensity>(row?.intensity ?? 'moderate');
  const [duration, setDuration] = useState(existing?.durationMin ? String(existing.durationMin) : '');
  const [distance, setDistance] = useState(row?.distanceKm ? String(row.distanceKm) : '');
  const [hr, setHr] = useState(row?.avgHeartRate ? String(row.avgHeartRate) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [picking, setPicking] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const d = parse(duration);
  const km = parse(distance);
  const bpm = parse(hr);
  const errors = {
    duration:
      d === null
        ? 'Enter how long you exercised'
        : d === 'invalid' || d < 1 || d > 1440 || !Number.isInteger(d)
          ? 'Enter whole minutes (1–1440)'
          : undefined,
    distance: km === 'invalid' || (typeof km === 'number' && km > 1000) ? 'Enter a valid distance' : undefined,
    hr: bpm === 'invalid' || (typeof bpm === 'number' && (bpm < 30 || bpm > 250)) ? 'Heart rate must be 30–250 bpm' : undefined,
    exercise: exercise ? undefined : 'Choose an activity',
  };
  const valid = !Object.values(errors).some(Boolean);
  const minutes = typeof d === 'number' ? d : 0;
  const activity = isCardioActivity(exercise?.metKey) ? exercise.metKey : 'other';
  const kcal = estimateCardioCalories({ activity, intensity, minutes, bodyweightKg });
  const pace = formatPace(paceMinPerKm(minutes, typeof km === 'number' ? km : null));

  const submit = () => {
    setSubmitted(true);
    if (!valid || !exercise || typeof d !== 'number') return;
    const startedAt = existing && existing.localDate === date ? existing.startedAt : eatenAtFor(date);
    save.mutate(
      {
        id: existing?.id,
        input: {
          startedAt,
          exerciseId: exercise.id,
          intensity,
          durationMin: d,
          distanceKm: typeof km === 'number' && km > 0 ? km : null,
          avgHeartRate: typeof bpm === 'number' ? Math.round(bpm) : null,
          notes,
          bodyweightKg,
        },
      },
      {
        onSuccess: (id) => {
          showToast({ type: 'success', text1: existing ? 'Workout updated' : 'Workout saved' });
          if (existing) goBackOr({ pathname: '/workout/[workoutId]', params: { workoutId: id } });
          else router.replace({ pathname: '/workout/[workoutId]', params: { workoutId: id, saved: '1' } });
        },
      },
    );
  };

  return (
    <>
      <DateSelector value={date} onChange={setDate} />
      <Surface padded={false}>
        <ListRow
          icon="run"
          iconColor="activity"
          title={exercise?.name ?? 'Choose activity'}
          subtitle="Activity"
          onPress={() => setPicking(true)}
          last
        />
      </Surface>
      {submitted && errors.exercise ? (
        <AppText variant="caption" color="negative">
          {errors.exercise}
        </AppText>
      ) : null}

      <View style={styles.field}>
        <AppText variant="caption">Intensity</AppText>
        <SegmentedControl value={intensity} options={INTENSITY_OPTIONS} onChange={setIntensity} accessibilityLabel="Intensity" />
      </View>

      <InputField
        label="Duration"
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        suffix="min"
        error={submitted || duration ? errors.duration : undefined}
      />
      <InputField
        label="Distance (optional)"
        value={distance}
        onChangeText={setDistance}
        keyboardType="decimal-pad"
        suffix="km"
        error={errors.distance}
        hint={pace ? `Pace ${pace}` : undefined}
      />
      <InputField
        label="Average heart rate (optional)"
        value={hr}
        onChangeText={setHr}
        keyboardType="number-pad"
        suffix="bpm"
        error={errors.hr}
        hint="Saved for your records; not used in the estimate."
      />
      <InputField label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={1000} multiline />

      <Surface muted>
        <AppText variant="bodyStrong" accessibilityLabel={kcal > 0 ? `Estimated ${kcal} kilocalories burned` : undefined}>
          {kcal > 0 ? `≈ ${kcal.toLocaleString('en-US')} kcal (estimate)` : 'Enter a duration to see the estimated burn'}
        </AppText>
        <AppText variant="caption">
          MET-based, using {Math.round(bodyweightKg * 10) / 10} kg body weight. Not added to your food budget.
        </AppText>
      </Surface>

      {save.isError ? <ErrorToast title="Couldn't save the workout" message="Nothing was saved. Try again." /> : null}
      <Button label={existing ? 'Save changes' : 'Save workout'} onPress={submit} loading={save.isPending} fullWidth />

      <ExercisePicker
        visible={picking}
        kind="cardio"
        onClose={() => setPicking(false)}
        onPick={(e) => {
          setPicking(false);
          setExercise(e);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({ field: { gap: Space.sm } });
