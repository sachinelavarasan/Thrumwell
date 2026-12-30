import {
  DuplicateExerciseError,
  type ExerciseCategory,
  type ExerciseKind,
  type ExerciseRecord,
  type WorkoutSummary,
} from '@thrumwell/db';
import type { PersonalRecord } from '@thrumwell/nutrition-core';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AppText, BottomSheet, Button, ChipGroup, ListRow, SearchInput, Surface, Tag } from '@/components/ui';
import { Space } from '@/theme/tokens';

import {
  CATEGORY_LABELS,
  isTrackedWorkout,
  RECORD_LABELS,
  STRENGTH_CATEGORIES,
  workoutSubtitle,
  workoutTitle,
  workoutWhen,
} from './format';
import { useCreateExercise, useExerciseSearch, useRecentExercises } from './queries';

// ───────────────────────────── lists ─────────────────────────────

/**
 * Workouts with their start time first, so several of the same kind (e.g.
 * two tracked runs) are told apart. `withDate` for lists spanning days.
 */
export function WorkoutList({
  workouts,
  onOpen,
  withDate = false,
}: {
  workouts: readonly WorkoutSummary[];
  onOpen: (id: string) => void;
  withDate?: boolean;
}) {
  return (
    <Surface padded={false}>
      {workouts.map((w, i) => (
        <ListRow
          key={w.id}
          icon={isTrackedWorkout(w) ? 'map-marker-path' : w.type === 'cardio' ? 'run' : 'dumbbell'}
          iconColor={w.type === 'cardio' ? 'coral' : 'activity'}
          title={workoutTitle(w)}
          subtitle={`${workoutWhen(w, withDate)} · ${workoutSubtitle(w)}`}
          onPress={() => onOpen(w.id)}
          last={i === workouts.length - 1}
        />
      ))}
    </Surface>
  );
}

export function RecordBadge({ label }: { label: string }) {
  return <Tag label={label} tone="gold" icon="trophy-outline" accessibilityLabel={`Personal record: ${label}`} />;
}

export function RecordBadges({ records }: { records: readonly PersonalRecord[] | undefined }) {
  if (!records?.length) return null;
  return (
    <View style={styles.badges}>
      {records.map((r) => (
        <RecordBadge key={r.kind} label={RECORD_LABELS[r.kind]} />
      ))}
    </View>
  );
}

// ───────────────────────────── exercise picker ─────────────────────────────

const CATEGORY_OPTIONS = STRENGTH_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }));

/** Search the library and pick (or create) an exercise. */
export function ExercisePicker({
  visible,
  kind,
  onPick,
  onClose,
}: {
  visible: boolean;
  kind: ExerciseKind;
  onPick: (e: ExerciseRecord) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ExerciseCategory | null>(null);
  const [creating, setCreating] = useState(false);
  const results = useExerciseSearch(query, kind);
  const recent = useRecentExercises(kind);
  const create = useCreateExercise();

  const trimmed = query.trim();
  const exact = results.data?.some((e) => e.name.toLowerCase() === trimmed.toLowerCase());
  const pick = (e: ExerciseRecord) => {
    setQuery('');
    setCreating(false);
    setCategory(null);
    onPick(e);
  };
  const submitCustom = () => {
    const cat: ExerciseCategory | null = kind === 'cardio' ? 'cardio' : category;
    if (!cat) return;
    create.mutate({ name: trimmed, category: cat }, { onSuccess: pick });
  };
  const createError =
    create.error instanceof DuplicateExerciseError
      ? 'That exercise already exists.'
      : create.error
        ? "Couldn't create the exercise."
        : null;

  const showRecent = trimmed === '' && (recent.data?.length ?? 0) > 0;
  return (
    <BottomSheet visible={visible} tall title={kind === 'cardio' ? 'Choose activity' : 'Add exercise'} onClose={onClose}>
      <SearchInput
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          setCreating(false);
        }}
        placeholder="Search exercises"
        label="Search exercises"
      />
      <View style={styles.flex}>
        <ScrollList>
          {showRecent ? (
            <View style={styles.group}>
              <AppText variant="label">Recent</AppText>
              <Surface padded={false}>
                {recent.data!.map((e, i) => (
                  <ListRow
                    key={e.id}
                    title={e.name}
                    subtitle={CATEGORY_LABELS[e.category]}
                    onPress={() => pick(e)}
                    last={i === recent.data!.length - 1}
                  />
                ))}
              </Surface>
            </View>
          ) : null}
          {trimmed && !exact ? (
            <Surface style={styles.group}>
              {!creating ? (
                <Button label={`Create “${trimmed}”`} icon="plus" variant="secondary" onPress={() => setCreating(true)} />
              ) : (
                <>
                  <AppText variant="bodyStrong">New exercise: {trimmed}</AppText>
                  {kind === 'strength' ? (
                    <ChipGroup value={category} options={CATEGORY_OPTIONS} onChange={setCategory} accessibilityLabel="Muscle group" />
                  ) : null}
                  {createError ? (
                    <AppText variant="caption" color="negative">
                      {createError}
                    </AppText>
                  ) : null}
                  <Button
                    label="Create and add"
                    onPress={submitCustom}
                    disabled={kind === 'strength' && !category}
                    loading={create.isPending}
                  />
                </>
              )}
            </Surface>
          ) : null}
          <View style={styles.group}>
            {showRecent ? <AppText variant="label">All</AppText> : null}
            {results.data && results.data.length === 0 ? (
              <AppText variant="bodySecondary">No matches.</AppText>
            ) : (
              <Surface padded={false}>
                {(results.data ?? []).map((e, i) => (
                  <ListRow
                    key={e.id}
                    title={e.name}
                    subtitle={CATEGORY_LABELS[e.category]}
                    onPress={() => pick(e)}
                    last={i === results.data!.length - 1}
                  />
                ))}
              </Surface>
            )}
          </View>
        </ScrollList>
      </View>
    </BottomSheet>
  );
}

// FlatList would virtualise, but ~100 rows render fine and keep tests simple.
function ScrollList({ children }: { children: ReactNode }) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollList}>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs },
  group: { gap: Space.sm },
  scrollList: { gap: Space.lg, paddingBottom: Space.huge },
});
