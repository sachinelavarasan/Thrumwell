/**
 * Start/stop live tracking. GPS runs as a location foreground service (with
 * a persistent notification) so it keeps going with the screen off; that
 * only needs "while in use" location permission, never background location.
 * That service also keeps the step counter reporting (see services/step-counter).
 */
import * as Location from 'expo-location';
import { Pedometer } from 'expo-sensors';

import { readStepTotal, stopStepCounter } from '@/services/step-counter';
import { Colors } from '@/theme/tokens';

import { ensureLiveNotificationPermission, hideLiveNotification, showLiveNotification } from './live-notification';
import { clearSession, newSession, readSession, writeSession, type LiveSession, type TrackKind } from './session';
import { LIVE_TRACK_TASK } from './task';

export class TrackingError extends Error {
  constructor(
    public readonly kind: 'location_denied' | 'location_blocked' | 'location_off' | 'start_failed',
    message: string,
  ) {
    super(message);
    this.name = 'TrackingError';
  }
}

const NOTIFICATION: Record<TrackKind, { title: string; body: string }> = {
  walk: { title: 'Tracking your walk', body: 'Recording time and distance. Open Thrumwell to pause or finish.' },
  run: { title: 'Tracking your run', body: 'Recording time and distance. Open Thrumwell to pause or finish.' },
};

async function ensureLocation(): Promise<void> {
  const current = await Location.getForegroundPermissionsAsync();
  const perm = current.granted ? current : await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) {
    throw perm.canAskAgain
      ? new TrackingError('location_denied', 'Location is needed to measure distance and pace.')
      : new TrackingError('location_blocked', 'Location is turned off for Thrumwell. Allow it in system settings.');
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    throw new TrackingError('location_off', 'Turn on location (GPS) on your phone, then start again.');
  }
}

/** Ask for step-sensor access. Optional: tracking works without it. */
export async function ensureSteps(): Promise<boolean> {
  try {
    if (!(await Pedometer.isAvailableAsync())) return false;
    const perm = await Pedometer.getPermissionsAsync();
    if (perm.granted) return true;
    return (await Pedometer.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function startTracking(profileId: string, kind: TrackKind, now = Date.now()): Promise<LiveSession> {
  await ensureLocation();
  await ensureSteps();
  await ensureLiveNotificationPermission();
  const session = newSession(profileId, kind, now);
  writeSession(session);
  try {
    await Location.startLocationUpdatesAsync(LIVE_TRACK_TASK, {
      accuracy: Location.Accuracy.High,
      // Fixes every few seconds even when standing still, so the live counter keeps
      // ticking with the screen off; drift while still is filtered out of the distance.
      timeInterval: 4000,
      distanceInterval: 0,
      mayShowUserSettingsDialog: true,
      foregroundService: {
        notificationTitle: NOTIFICATION[kind].title,
        notificationBody: NOTIFICATION[kind].body,
        notificationColor: Colors.accent,
        // If Android kills the app, stop GPS too; the session is offered for saving on next open.
        killServiceOnDestroy: true,
      },
    });
  } catch (e) {
    clearSession();
    await hideLiveNotification();
    throw new TrackingError('start_failed', e instanceof Error ? e.message : 'Couldn’t start GPS tracking.');
  }
  // Start it now, so the first reading is there by the first GPS fix.
  readStepTotal();
  await showLiveNotification(session, now, true);
  return session;
}

/** True while GPS updates are being recorded (false after the app was killed). */
export async function isRecording(): Promise<boolean> {
  try {
    return await Location.hasStartedLocationUpdatesAsync(LIVE_TRACK_TASK);
  } catch {
    return false;
  }
}

/** Stop GPS and the live notification. The session file is left for the caller to save or discard. */
export async function stopTracking(): Promise<void> {
  stopStepCounter();
  await hideLiveNotification();
  try {
    if (await Location.hasStartedLocationUpdatesAsync(LIVE_TRACK_TASK)) {
      await Location.stopLocationUpdatesAsync(LIVE_TRACK_TASK);
    }
  } catch {
    // Already stopped.
  }
}

export async function discardTracking(): Promise<void> {
  await stopTracking();
  clearSession();
}

export { readSession };
