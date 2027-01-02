import type { AppSettings, SettingKey } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { profileKeys } from '@/features/profile/queries';

/** One `{ key, value }` pair, correlated per key. */
export type SettingUpdate = { [K in SettingKey]: { key: K; value: AppSettings[K] } }[SettingKey];

export const settingsKeys = { all: ['settings'] as const };

/** Workout / rest day settings are part of the target history, so that is read again too. */
const refreshSettings = (qc: QueryClient) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: settingsKeys.all }),
    qc.invalidateQueries({ queryKey: profileKeys.targetHistory }),
  ]);

/** All app settings (defaults applied), from SQLite. */
export function useSettings() {
  const { settings } = useRepositories();
  return useQuery({ queryKey: settingsKeys.all, queryFn: () => settings.getAll() });
}

export function useUpdateSetting() {
  const { settings } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (update: SettingUpdate) => {
      // Narrowing a correlated union through a generic call needs one cast.
      settings.set(update.key, update.value as never);
    },
    onSuccess: () => refreshSettings(qc),
  });
}

/** Add or remove one planned training weekday. Reads the stored list, so quick taps can't undo each other. */
export function useToggleTrainingDay() {
  const { settings } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (day: number) => {
      const days = settings.get('trainingDays');
      const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
      settings.set('trainingDays', next);
    },
    onSuccess: () => refreshSettings(qc),
  });
}

/** The "Food amounts" preference ('g' until settings load). Stored amounts are always grams. */
export function useFoodUnit() {
  return useSettings().data?.foodUnit ?? 'g';
}
