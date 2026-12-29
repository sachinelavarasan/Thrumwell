import { weightChange } from '@thrumwell/nutrition-core';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { eatenAtFor } from '@/features/food/format';
import { profileKeys } from '@/features/profile/queries';

export const todayKeys = {
  water: (date: string) => ['water', date] as const,
  activity: ['activity'] as const,
  activityDay: (date: string) => ['activity', 'day', date] as const,
  activityRange: (from: string, to: string) => ['activity', 'range', from, to] as const,
  body: ['body'] as const,
  latestWeight: ['body', 'latest'] as const,
  weightTrend: ['body', 'trend'] as const,
};

/** Keeps the last day on screen while the next one loads, so the page updates in place instead of blinking. */
export function useActivityDay(localDate: string) {
  const { activity } = useRepositories();
  return useQuery({ queryKey: todayKeys.activityDay(localDate), queryFn: () => activity.day(localDate), placeholderData: keepPreviousData });
}

/** Synchronous per-day activity summary over an inclusive date list. */
export function useActivityRange(dates: readonly string[]) {
  const { activity } = useRepositories();
  const from = dates[0] ?? '';
  const to = dates[dates.length - 1] ?? '';
  return useQuery({
    queryKey: todayKeys.activityRange(from, to),
    queryFn: () => dates.map((d) => activity.day(d)),
    enabled: dates.length > 0,
  });
}

/** The latest walk or run and the ones before it. */
export function useRecentMoves() {
  const { activity } = useRepositories();
  // Under the workouts root, so saving, deleting or importing a workout refreshes it.
  return useQuery({ queryKey: ['workouts', 'moves'], queryFn: () => activity.recentMoves() });
}

/** Distance covered in workouts over a date range. */
export function useWorkoutDistance(from: string, to: string) {
  const { activity } = useRepositories();
  return useQuery({ queryKey: ['workouts', 'distance', from, to], queryFn: () => activity.workoutDistanceKm(from, to) });
}

export function useLatestWeight() {
  const { body } = useRepositories();
  return useQuery({ queryKey: todayKeys.latestWeight, queryFn: () => body.latest() });
}

/** Keeps the last day on screen while the next one loads, so the page updates in place instead of blinking. */
export function useWaterDay(localDate: string) {
  const { water } = useRepositories();
  return useQuery({ queryKey: todayKeys.water(localDate), queryFn: () => water.dayTotalMl(localDate), placeholderData: keepPreviousData });
}

export function useAddWater() {
  const { water } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { localDate: string; amountMl: number }) => water.add({ ...v, loggedAt: eatenAtFor(v.localDate) }),
    onSuccess: (_id, v) => qc.invalidateQueries({ queryKey: todayKeys.water(v.localDate) }),
  });
}

export function useRemoveLastWater() {
  const { water } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (localDate: string) => water.removeLast(localDate),
    onSuccess: (_r, localDate) => qc.invalidateQueries({ queryKey: todayKeys.water(localDate) }),
  });
}

/** Change vs about a week ago, from the last 60 days of weigh-ins. */
export function useWeightTrend() {
  const { body } = useRepositories();
  return useQuery({
    queryKey: todayKeys.weightTrend,
    queryFn: () => weightChange(body.since(Date.now() - 60 * 86_400_000)),
  });
}

/** Weigh-ins of the last 60 days, oldest first, for the Today sparkline. */
export function useWeightSeries() {
  const { body } = useRepositories();
  return useQuery({
    queryKey: [...todayKeys.weightTrend, 'series'] as const,
    queryFn: () => body.since(Date.now() - 60 * 86_400_000),
  });
}

export function useLogWeight() {
  const { body } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { weightKg: number; measuredAt: number; note?: string | null }) => body.logWeight(v),
    // Targets may have been re-suggested: refresh the goal too.
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: todayKeys.body }), qc.invalidateQueries({ queryKey: profileKeys.root })]),
  });
}
