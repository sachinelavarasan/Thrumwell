import type { Reminder, ReminderKind } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import {
  ensureNotificationPermission,
  hasNotificationPermission,
  syncReminders,
  type PermissionState,
} from '@/services/notifications/reminders';

export const reminderKeys = {
  all: ['reminders'] as const,
  permission: ['reminders', 'permission'] as const,
};

export function useReminders() {
  const { reminders } = useRepositories();
  return useQuery({ queryKey: reminderKeys.all, queryFn: () => reminders.getAll() });
}

export function useNotificationPermission() {
  return useQuery({ queryKey: reminderKeys.permission, queryFn: hasNotificationPermission });
}

export class PermissionDeniedError extends Error {
  constructor(public readonly state: Exclude<PermissionState, 'granted'>) {
    super('Notifications are not allowed');
    this.name = 'PermissionDeniedError';
  }
}

/**
 * Save one reminder and mirror the whole set into the OS schedule. Turning a
 * reminder on asks for notification permission first; if refused, nothing
 * is saved and the error says whether the system will ask again.
 */
export function useUpdateReminder() {
  const { reminders } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, patch }: { kind: ReminderKind; patch: Partial<Reminder> }) => {
      if (patch.enabled) {
        const state = await ensureNotificationPermission();
        if (state !== 'granted') throw new PermissionDeniedError(state);
      }
      reminders.set(kind, patch);
      await syncReminders(reminders.getAll());
    },
    onSettled: () => qc.invalidateQueries({ queryKey: reminderKeys.all }),
  });
}
