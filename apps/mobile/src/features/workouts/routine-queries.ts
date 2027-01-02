import type { RoutineInput } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useRepositories } from '@/database/context';

import { parseLive, type LiveWorkout } from './live';

// Under the workouts root: saving a workout updates when its routine was last done.
const keys = {
  routines: ['workouts', 'routines'] as const,
  routine: (id: string) => ['workouts', 'routines', id] as const,
  live: ['workouts', 'live'] as const,
};

export function useRoutines() {
  const { routines } = useRepositories();
  return useQuery({ queryKey: keys.routines, queryFn: () => routines.list() });
}

export function useRoutine(id: string) {
  const { routines } = useRepositories();
  return useQuery({ queryKey: keys.routine(id), queryFn: () => routines.get(id) });
}

export function useSaveRoutine() {
  const { routines } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: RoutineInput }) => routines.save(input, id),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.routines }),
  });
}

export function useDeleteRoutine() {
  const { routines } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => routines.delete(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.routines }),
  });
}

/** The unfinished workout, if there is one. */
export function useLiveWorkout() {
  const read = useReadLive();
  return useQuery({ queryKey: keys.live, queryFn: read });
}

export function useReadLive() {
  const { routines, exercises, settings } = useRepositories();
  return useCallback(
    () => parseLive(routines.live(), (id) => exercises.get(id) != null, settings.getAll().weightUnit, Date.now()),
    [routines, exercises, settings],
  );
}

export function useStoreLive() {
  const { routines } = useRepositories();
  const qc = useQueryClient();
  return useCallback(
    (w: LiveWorkout | null) => {
      if (w) routines.saveLive(w);
      else routines.clearLive();
      qc.setQueryData(keys.live, w);
    },
    [routines, qc],
  );
}
