import type { CardioWorkoutInput, ExerciseKind, Route, StrengthWorkoutInput } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';

export const workoutKeys = {
  root: ['workouts'] as const,
  detail: (id: string) => ['workouts', 'detail', id] as const,
  byDate: (date: string) => ['workouts', 'date', date] as const,
  recent: (limit: number) => ['workouts', 'recent', limit] as const,
  days: (from: string, to: string) => ['workouts', 'days', from, to] as const,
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

export function useRecentWorkouts(limit = 5) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.recent(limit), queryFn: () => workouts.recent(limit) });
}

export function useWorkoutDays(from: string, to: string) {
  const { workouts } = useRepositories();
  return useQuery({ queryKey: workoutKeys.days(from, to), queryFn: () => workouts.daysWithWorkouts(from, to) });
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
  const { workouts } = useRepositories();
  const invalidate = useInvalidateWorkouts();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: StrengthWorkoutInput }) => {
      if (id) {
        workouts.updateStrength(id, input);
        return id;
      }
      return workouts.createStrength(input);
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
