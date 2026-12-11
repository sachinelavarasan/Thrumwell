import type { AppSettings, SettingKey } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';

/** One `{ key, value }` pair, correlated per key. */
export type SettingUpdate = { [K in SettingKey]: { key: K; value: AppSettings[K] } }[SettingKey];

export const settingsKeys = { all: ['settings'] as const };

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
    onSuccess: () => qc.invalidateQueries({ queryKey: settingsKeys.all }),
  });
}

/** The "Food amounts" preference ('g' until settings load). Stored amounts are always grams. */
export function useFoodUnit() {
  return useSettings().data?.foodUnit ?? 'g';
}
