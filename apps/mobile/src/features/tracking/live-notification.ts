/**
 * The live counter shown in the notification shade and on the lock screen
 * while tracking: "Walk · 1.42 km · 1,930 steps" / "12:34 moving · 6:05 /km". It's
 * refreshed (in place, silently) as GPS fixes arrive, which the background
 * task receives every few seconds even with the screen off.
 *
 * The numbers go into the notification Android already requires for the GPS
 * service, so there is only one. Installs without that native code get a
 * second, separate notification instead.
 *
 * Optional: if notifications aren't allowed, tracking works the same.
 */
import * as Notifications from 'expo-notifications';

import { canUpdateTrackingNotification, updateTrackingNotification } from '@/services/tracking-notification';

import {
  formatClock,
  formatKm,
  formatPace,
  gpsLost,
  KIND_LABEL,
  MIN_SAVE_MS,
  movingMs,
  paceSecPerKm,
  stepsAreLive,
  type LiveSession,
} from './session';

export const LIVE_NOTIFICATION_ID = 'live-tracking';
const CHANNEL_ID = 'live-tracking';
/** Don't redraw the notification more often than this. */
export const LIVE_NOTIFICATION_INTERVAL_MS = 5000;

let lastShownAt = 0;
let channelReady = false;

export function liveNotificationContent(s: LiveSession, now: number): { title: string; body: string } {
  const ms = movingMs(s, now);
  const pace = paceSecPerKm(s.distanceM, ms);
  const state = s.status === 'paused' ? 'Paused · ' : gpsLost(s, now) ? 'No GPS signal · ' : '';
  return {
    // Only a count that keeps going with the screen off: a frozen one would be wrong here.
    title: `${KIND_LABEL[s.kind]} · ${formatKm(s.distanceM)} km${
      stepsAreLive(s) ? ` · ${s.steps.toLocaleString('en-US')} ${s.steps === 1 ? 'step' : 'steps'}` : ''
    }`,
    body: `${state}${formatClock(ms)} moving${pace != null ? ` · ${formatPace(pace)} /km` : ''}${
      ms < MIN_SAVE_MS ? ` · saves after ${formatClock(MIN_SAVE_MS)}` : ''
    }`,
  };
}

async function ensureChannel(): Promise<void> {
  if (channelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Live tracking',
    description: 'Time, distance, steps and pace while you track a walk or run.',
    importance: Notifications.AndroidImportance.LOW, // silent, no pop-up
    sound: null,
    vibrationPattern: null,
    enableVibrate: false,
    showBadge: false,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  channelReady = true;
}

/** Show or refresh the live notification. `force` skips the rate limit (start, pause, resume). */
export async function showLiveNotification(s: LiveSession, now = Date.now(), force = false): Promise<void> {
  if (!force && now - lastShownAt < LIVE_NOTIFICATION_INTERVAL_MS) return;
  lastShownAt = now;
  if (canUpdateTrackingNotification) {
    const { title, body } = liveNotificationContent(s, now);
    // Not up yet (the service takes a moment to start): try again with the next GPS fix.
    if (!updateTrackingNotification(title, body)) lastShownAt = 0;
    return;
  }
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await ensureChannel();
    await Notifications.scheduleNotificationAsync({
      identifier: LIVE_NOTIFICATION_ID,
      content: {
        ...liveNotificationContent(s, now),
        data: { kind: 'live-tracking' },
        sticky: true,
        autoDismiss: false,
        priority: Notifications.AndroidNotificationPriority.LOW,
      },
      trigger: { channelId: CHANNEL_ID },
    });
  } catch {
    // Best effort: the tracking itself doesn't depend on it.
  }
}

export async function hideLiveNotification(): Promise<void> {
  lastShownAt = 0;
  try {
    await Notifications.dismissNotificationAsync(LIVE_NOTIFICATION_ID);
  } catch {
    // Already gone.
  }
}

/** Ask once for notification permission so the live counter can show. Non-fatal. */
export async function ensureLiveNotificationPermission(): Promise<void> {
  try {
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted && p.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch {
    // Not critical.
  }
}

export const isLiveTrackingNotification = (data: unknown) =>
  typeof data === 'object' && data !== null && (data as { kind?: unknown }).kind === 'live-tracking';
