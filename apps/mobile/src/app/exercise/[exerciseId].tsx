import type { ExerciseRecord, WeightUnit } from '@thrumwell/db';
import { weightFromKg } from '@thrumwell/nutrition-core';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LineChart } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  SectionHeader,
  SegmentedControl,
  Surface,
  showToast,
} from '@/components/ui';
import { dateLabel, todayLocal } from '@/features/food/format';
import { shortDate } from '@/features/progress/format';
import { useSettings } from '@/features/settings/use-settings';
import { CATEGORY_LABELS, formatDuration, formatPace, formatWeight, RECORD_LABELS } from '@/features/workouts/format';
import {
  useArchiveExercise,
  useCardioHistory,
  useExercise,
  useExerciseProgression,
  useExerciseRecords,
} from '@/features/workouts/queries';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

const openWorkout = (id: string) => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: id } });

export default function ExerciseDetailScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const exercise = useExercise(exerciseId);
  const settings = useSettings();
  const archive = useArchiveExercise();
  const [confirming, setConfirming] = useState(false);
  const e = exercise.data;

  return (
    <ScreenContainer>
      <StackHeader title={e?.name ?? 'Exercise'} />
      {exercise.isError ? (
        <ErrorState title="Couldn't load this exercise" />
      ) : exercise.data === undefined || !settings.data ? (
        <LoadingState />
      ) : !e ? (
        <ErrorState title="Exercise not found" />
      ) : (
        <>
          <AppText variant="bodySecondary">
            {CATEGORY_LABELS[e.category]}
            {e.isCustom ? ' · Custom' : ''}
            {e.archived ? ' · Archived' : ''}
          </AppText>
          {e.kind === 'strength' ? (
            <StrengthHistory exercise={e} unit={settings.data.weightUnit} />
          ) : (
            <CardioHistory exercise={e} />
          )}
          {e.isCustom && !e.archived ? (
            <>
              <Button
                label="Archive exercise"
                icon="archive-outline"
                variant="ghost"
                onPress={() => setConfirming(true)}
                fullWidth
              />
              <ConfirmationDialog
                visible={confirming}
                title="Archive this exercise?"
                message="It's hidden from the exercise list. Past workouts and records keep it."
                confirmLabel="Archive"
                onCancel={() => setConfirming(false)}
                onConfirm={() => {
                  setConfirming(false);
                  archive.mutate(e.id, {
                    onSuccess: () => {
                      showToast({ type: 'success', text1: 'Exercise removed' });
                      goBackOr('/exercise');
                    },
                  });
                }}
              />
            </>
          ) : null}
        </>
      )}
    </ScreenContainer>
  );
}

type Metric = 'top' | 'e1rm' | 'volume' | 'reps';

function StrengthHistory({ exercise, unit }: { exercise: ExerciseRecord; unit: WeightUnit }) {
  const progression = useExerciseProgression(exercise.id);
  const records = useExerciseRecords(exercise.id);
  const weighted = progression.data?.some((s) => s.topWeightKg != null) ?? false;
  const [metric, setMetric] = useState<Metric>('top');
  if (progression.isError || records.isError) return <ErrorState title="Couldn't load history" />;
  if (!progression.data || !records.data) return <LoadingState />;
  if (progression.data.length === 0) {
    return (
      <EmptyState
        icon="dumbbell"
        title="No sets logged yet"
        message="Add this exercise to a strength workout to track progress and records."
      />
    );
  }

  const active: Metric = weighted ? metric : 'reps';
  const value = (s: (typeof progression.data)[number]): number | null => {
    switch (active) {
      case 'top':
        return s.topWeightKg == null ? null : Math.round(weightFromKg(s.topWeightKg, unit) * 10) / 10;
      case 'e1rm':
        return s.bestOneRepMaxKg == null ? null : Math.round(weightFromKg(s.bestOneRepMaxKg, unit) * 10) / 10;
      case 'volume':
        return Math.round(weightFromKg(s.volumeKg, unit));
      case 'reps':
        return s.maxReps;
    }
  };
  const points = progression.data.flatMap((s) => {
    const v = value(s);
    return v == null ? [] : [{ date: s.localDate, label: shortDate(s.localDate), value: v }];
  });
  const unitLabel = active === 'reps' ? 'reps' : unit;
  const recordValue = (kind: string, v: number, reps?: number | null) =>
    kind === 'reps' ? `${v} reps` : kind === 'heaviest' && reps ? `${formatWeight(v, unit)} × ${reps}` : formatWeight(v, unit);

  return (
    <>
      <View>
        <SectionHeader title="Personal records" />
        <Surface padded={false}>
          {records.data.map((r, i) => (
            <ListRow
              key={r.kind}
              icon="trophy-outline"
              iconColor="gold"
              title={RECORD_LABELS[r.kind]}
              subtitle={dateLabel(r.localDate, todayLocal())}
              value={recordValue(r.kind, r.value, r.reps)}
              onPress={() => openWorkout(r.workoutId)}
              last={i === records.data.length - 1}
            />
          ))}
        </Surface>
        <AppText variant="caption" style={styles.note}>
          Est. 1-rep max uses the Epley formula on sets of 12 reps or fewer.
        </AppText>
      </View>

      <View>
        <SectionHeader title="Progress" />
        <Surface style={styles.card}>
          {weighted ? (
            <SegmentedControl
              value={metric}
              onChange={setMetric}
              accessibilityLabel="Progress measure"
              options={[
                { value: 'top', label: 'Top set' },
                { value: 'e1rm', label: '1RM' },
                { value: 'volume', label: 'Volume' },
              ]}
            />
          ) : null}
          <LineChart
            data={points}
            accessibilityLabel={`${points.length} sessions. Latest ${points[points.length - 1]?.value ?? 0} ${unitLabel}.`}
          />
          {points.length < 2 ? <AppText variant="caption">Log another session to see a trend.</AppText> : null}
        </Surface>
      </View>

      <View>
        <SectionHeader title="Sessions" />
        <Surface padded={false}>
          {[...progression.data]
            .reverse()
            .slice(0, 20)
            .map((s, i, arr) => (
              <ListRow
                key={s.workoutId}
                title={dateLabel(s.localDate, todayLocal())}
                subtitle={`${s.sets} sets · ${s.reps} reps${s.topWeightKg ? ` · top ${formatWeight(s.topWeightKg, unit)} × ${s.topWeightReps}` : ''}`}
                onPress={() => openWorkout(s.workoutId)}
                last={i === arr.length - 1}
              />
            ))}
        </Surface>
      </View>
    </>
  );
}

function CardioHistory({ exercise }: { exercise: ExerciseRecord }) {
  const history = useCardioHistory(exercise.id);
  if (history.isError) return <ErrorState title="Couldn't load history" />;
  if (!history.data) return <LoadingState />;
  if (history.data.length === 0) {
    return (
      <EmptyState icon="run" title="No sessions yet" message="Your times and distances show here once you log one." />
    );
  }
  const points = history.data.map((h) => ({ date: h.localDate, label: shortDate(h.localDate), value: h.durationMin }));
  const longest = Math.max(...history.data.map((h) => h.durationMin));
  const farthest = Math.max(0, ...history.data.map((h) => h.distanceKm ?? 0));
  return (
    <>
      <Surface style={styles.card}>
        <AppText variant="label">Minutes per session</AppText>
        <LineChart data={points} accessibilityLabel={`${points.length} sessions. Longest ${longest} minutes.`} />
        <AppText variant="caption">
          Longest {formatDuration(longest)}
          {farthest > 0 ? ` · farthest ${Math.round(farthest * 100) / 100} km` : ''}
        </AppText>
      </Surface>
      <View>
        <SectionHeader title="Sessions" />
        <Surface padded={false}>
          {[...history.data]
            .reverse()
            .slice(0, 20)
            .map((h, i, arr) => {
              const pace = formatPace(h.paceMinPerKm);
              return (
                <ListRow
                  key={h.workoutId}
                  title={dateLabel(h.localDate, todayLocal())}
                  subtitle={[
                    formatDuration(h.durationMin),
                    h.distanceKm ? `${h.distanceKm} km` : null,
                    pace,
                    `≈ ${h.estCalories} kcal`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => openWorkout(h.workoutId)}
                  last={i === arr.length - 1}
                />
              );
            })}
        </Surface>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: Space.md },
  note: { marginTop: Space.sm },
});
