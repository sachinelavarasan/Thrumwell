import { weightChange } from '@thrumwell/nutrition-core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { profileKeys } from '@/features/profile/queries';

export const todayKeys = {
  activity: ['activity'] as const,
  activityDay: (date: string) => ['activity', 'day', date] as const,
  activityRange: (from: string, to: string) => ['activity', 'range', from, to] as const,
  body: ['body'] as const,
  latestWeight: ['body', 'latest'] as const,
  weightTrend: ['body', 'trend'] as const,
};

export function useActivityDay(localDate: string) {
  const { activity } = useRepositories();
  return useQuery({ queryKey: todayKeys.activityDay(localDate), queryFn: () => activity.day(localDate) });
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

export function useLatestWeight() {
  const { body } = useRepositories();
  return useQuery({ queryKey: todayKeys.latestWeight, queryFn: () => body.latest() });
}

/** Change vs about a week ago, from the last 60 days of weigh-ins. */
export function useWeightTrend() {
  const { body } = useRepositories();
  return useQuery({
    queryKey: todayKeys.weightTrend,
    queryFn: () => weightChange(body.since(Date.now() - 60 * 86_400_000)),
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
