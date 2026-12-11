/**
 * Background GPS for live tracking. TaskManager requires the task to be
 * defined at module top level (imported from the root layout), because
 * Android may run it while no screen is mounted.
 */
import * as TaskManager from 'expo-task-manager';

import { showLiveNotification } from './live-notification';
import { addFixes, updateSession, type LocationFix } from './session';

export const LIVE_TRACK_TASK = 'thrumwell-live-track';

/** UI listeners notified after each batch of fixes (only while the UI is alive). */
export const fixListeners = new Set<() => void>();

TaskManager.defineTask<{ locations?: LocationFix[] }>(LIVE_TRACK_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const s = updateSession((cur) => addFixes(cur, data.locations!));
  for (const listener of fixListeners) listener();
  if (s) await showLiveNotification(s);
});
