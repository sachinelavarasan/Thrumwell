import type { CardioWorkoutInput, ExerciseKind, Route, StrengthWorkoutInput } from '@thrumwell/db';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';

export const workoutKeys = {
  root: ['workouts'] as const,
  detail: (id: string) => ['workouts', 'detail', id] as const,
  byDate: (date: string) => ['workouts', 'date', date] as const,
  between: (from: string, to: string) => ['workouts', 'between', from, to] as const,
  weekly: (weeks: number, today: string, startsOn: 0 | 1) => ['workouts', 'weekly', weeks, today, startsOn] as const,
  recordsIn: (id: string) => ['workouts', 'records-in', id] as const,
  route: (id: string) => ['workouts', 'route', id] as const,
  exercises: ['exercises'] as const,
  search: (q: string, kind?: ExerciseKind) => ['exercises', 'search', kind ?? 'all', q] as const,
  recentExercises: (kind?: ExerciseKind) => ['exercises', 'recent', kind ?? 'all'] as const,
  exercise: (id: string) => ['exercises', 'detail', id] as const,
  /** Under the workouts root: changes whenever a workout is saved. */
  progression: (id: string) => ['workouts', 'exercise', id, 'progression'] as const,
  records: (id: string) => ['workouts', 'exercise', id, 'records'] as const,
  cardio: (id: string) => ['workouts', 'exercise', id, 'cardio'] as const,
};

export function useWorkout(id: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.detail(id), queryFn: () => workouts.get(id) });
}

/** GPS route of a tracked walk or run; null when the workout has none. */
export function useWorkoutRoute(id: string, enabled = true) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.route(id), queryFn: () => workouts.route(id), enabled });
}

export function useWorkoutsOnDate(date: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.byDate(date), queryFn: () => workouts.byDate(date) });
}

/** Every workout in a date range, newest first. */
export function useWorkoutsBetween(from: string, to: string) {
  const { workouts } = useRepositories();
  return useQuery({
    queryKey: workoutKeys.between(from, to),
    queryFn: () => workouts.between(from, to),
    placeholderData: keepPreviousData,
  });
}

export function useWeeklyTotals(weeks: number, today: string, startsOn: 0 | 1 = 1) {
  const { workouts } = useRepositories();
  return useQuery({
    queryKey: workoutKeys.weekly(weeks, today, startsOn),
    queryFn: () => workouts.weeklyTotals(weeks, today, startsOn),
  });
}

export function useRecordsIn(workoutId: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.recordsIn(workoutId), queryFn: () => workouts.recordsIn(workoutId) });
}

export function useExerciseSearch(query: string, kind?: ExerciseKind) {
  const { exercises } = useRepositories();
  return useQuery({ queryKey: workoutKeys.search(query.trim(), kind), queryFn: () => exercises.search(query, { kind }) });
}

export function useRecentExercises(kind?: ExerciseKind) {
  const { exercises } = useRepositories();
  return useQuery({ queryKey: workoutKeys.recentExercises(kind), queryFn: () => exercises.recent(6, { kind }) });
}

export function useExercise(id: string) {
  const { exercises } = useRepositories();
  return useQuery({ queryKey: workoutKeys.exercise(id), queryFn: () => exercises.get(id) });
}

export function useExerciseProgression(id: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.progression(id), queryFn: () => workouts.progression(id) });
}

export function useExerciseRecords(id: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.records(id), queryFn: () => workouts.personalRecords(id) });
}

export function useCardioHistory(id: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.cardio(id), queryFn: () => workouts.cardioHistory(id) });
}

function useInvalidateWorkouts() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: workoutKeys.root }),
      qc.invalidateQueries({ queryKey: workoutKeys.exercises }),
      qc.invalidateQueries({ queryKey: ['activity'] }),
    ]);
}

export function useSaveStrength() {
  const { workouts, routines } = useRepositories();
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: async ({ id, input, live }: { id?: string; input: StrengthWorkoutInput; live?: { routineId: string | null } }) => {
      if (id) {
        workouts.updateStrength(id, input);
        return id;
      }
      const created = workouts.createStrength(input);
      // Right after the save, so closing the app can't bring a saved workout back as unfinished.
      if (live) routines.clearLive();
      if (live?.routineId) routines.markUsed(live.routineId, input.startedAt);
      return created;
    },
    onSuccess: invalidate,
  });
}

export function useSaveCardio() {
  const { workouts } = useRepositories();
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: async ({ id, input, tracked, route }: { id?: string; input: CardioWorkoutInput; tracked?: boolean; route?: Route }) => {
      if (id) {
        workouts.updateCardio(id, input);
        return id;
      }
      return workouts.createCardio(input, tracked ? 'tracked' : 'manual', route);
    },
    onSuccess: invalidate,
  });
}

export function useDeleteWorkout() {
  const { workouts } = useRepositories();
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: async (id: string) => workouts.delete(id),
    onSuccess: invalidate,
  });
}

export function useCreateExercise() {
  const { exercises } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Parameters<typeof exercises.createCustom>[0]) => exercises.createCustom(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: workoutKeys.exercises }),
  });
}

export function useArchiveExercise() {
  const { exercises } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => exercises.archive(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: workoutKeys.exercises }),
  });
}
