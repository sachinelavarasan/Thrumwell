import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useRepositories } from '@/database/context';
import { useHealthOwnership } from '@/database/profiles-context';
import { useHealthSync } from '@/features/health/queries';
import { configureNotificationHandler, syncReminders } from '@/services/notifications/reminders';

import { useWidgetSync } from './widget';

/** Re-sync Health Connect on open/foreground at most this often. */
export const AUTO_SYNC_INTERVAL_MS = 15 * 60_000;

/**
 * Invisible startup work for an onboarded user:
 * - re-arm reminder notifications from SQLite (survives reinstalls/OS updates);
 * - keep the home screen widget current;
 * - pull from Health Connect when it's on and the last sync is stale.
 * Failures are silent here; the settings screens show status and errors.
 */
export function AppTasks() {
  const repos = useRepositories();
  const { mutate } = useHealthSync();
  useWidgetSync();
  // Time of the last attempt (success or not), so failures don't retry in a loop.
  const lastAttempt = useRef(0);
  // Another account on this phone imports Health Connect: don't import it twice.
  const { isOwner } = useHealthOwnership();

  useEffect(() => {
    configureNotificationHandler();
    syncReminders(repos.reminders.getAll()).catch(() => {});
  }, [repos]);

  useEffect(() => {
    const maybeSync = () => {
      const now = Date.now();
      const s = repos.settings.getAll();
      if (!s.healthConnectEnabled || !isOwner) return;
      if (now - Math.max(s.healthLastSyncAt, lastAttempt.current) < AUTO_SYNC_INTERVAL_MS) return;
      lastAttempt.current = now;
      mutate();
    };
    maybeSync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') maybeSync();
    });
    return () => sub.remove();
  }, [repos, mutate, isOwner]);

  return null;
}
