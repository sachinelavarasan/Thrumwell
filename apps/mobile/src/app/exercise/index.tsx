import type { ExerciseKind } from '@thrumwell/db';
import { router } from 'expo-router';
import { useState } from 'react';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, ListRow, LoadingState, SearchInput, SegmentedControl, Surface } from '@/components/ui';
import { ExercisePicker } from '@/features/workouts/components';
import { CATEGORY_LABELS } from '@/features/workouts/format';
import { useExerciseSearch } from '@/features/workouts/queries';

type Filter = 'all' | ExerciseKind;
const FILTERS = [
  { value: 'all' as const, label: 'All' },
  { value: 'strength' as const, label: 'Strength' },
  { value: 'cardio' as const, label: 'Cardio' },
];

export default function ExerciseLibraryScreen() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState<ExerciseKind | null>(null);
  const results = useExerciseSearch(query, filter === 'all' ? undefined : filter);
  const open = (id: string) => router.push({ pathname: '/exercise/[exerciseId]', params: { exerciseId: id } });

  return (
    <ScreenContainer>
      <StackHeader title="Exercises" />
      <SearchInput value={query} onChangeText={setQuery} placeholder="Search exercises" label="Search exercises" />
      <SegmentedControl value={filter} options={FILTERS} onChange={setFilter} accessibilityLabel="Exercise type" />
      {results.isError ? (
        <ErrorState title="Couldn't load exercises" />
      ) : !results.data ? (
        <LoadingState />
      ) : results.data.length === 0 ? (
        <AppText variant="bodySecondary">No matches. Create it as a custom exercise below.</AppText>
      ) : (
        <Surface padded={false}>
          {results.data.map((e, i) => (
            <ListRow
              key={e.id}
              title={e.name}
              subtitle={`${CATEGORY_LABELS[e.category]}${e.isCustom ? ' · Custom' : ''}`}
              onPress={() => open(e.id)}
              last={i === results.data.length - 1}
            />
          ))}
        </Surface>
      )}
      <Button label="New strength exercise" icon="plus" variant="secondary" onPress={() => setCreating('strength')} fullWidth />
      <Button label="New cardio activity" icon="plus" variant="ghost" onPress={() => setCreating('cardio')} fullWidth />
      <ExercisePicker
        visible={creating != null}
        kind={creating ?? 'strength'}
        onClose={() => setCreating(null)}
        onPick={(e) => {
          setCreating(null);
          open(e.id);
        }}
      />
    </ScreenContainer>
  );
}
