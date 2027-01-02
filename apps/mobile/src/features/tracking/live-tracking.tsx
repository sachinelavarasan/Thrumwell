import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';

import { useOptionalProfiles } from '@/database/profiles-context';
import { countsInBackground, readStepTotal } from '@/services/step-counter';

import { discardTracking, isRecording, startTracking, stopTracking } from './controller';
import { hideLiveNotification, isLiveTrackingNotification, showLiveNotification } from './live-notification';
import {
  clearSession,
  countSteps,
  gpsLost as isGpsLost,
  movingMs,
  pause,
  readSession,
  resume,
  stepsAreLive,
  updateSession,
  type LiveSession,
  type TrackKind,
  type TrackPoint,
} from './session';
import { fixListeners } from './task';

export interface FinishedSession {
  kind: TrackKind;
  startedAt: number;
  endedAt: number;
  movingMs: number;
  distanceM: number;
  /** Steps counted by the phone's step sensor. */
  sensorSteps: number;
  /** They include steps taken with the screen off, not only while the app was open. */
  screenOffSteps: boolean;
  /** GPS route, one segment per stretch between pauses. */
  route: TrackPoint[][];
}

export interface LiveTrackingValue {
  /** This account's session, if one is running, paused or interrupted. */
  session: LiveSession | null;
  /** A session belonging to another account on this phone. */
  otherAccountSession: boolean;
  /** GPS stopped without finishing (e.g. Android closed the app). */
  interrupted: boolean;
  /** Steps including the current sensor segment. */
  steps: number;
  /** The step sensor is counting right now. */
  countingSteps: boolean;
  /** Recording, but no usable GPS fix lately (location off, or no signal). */
  gpsLost: boolean;
  now: number;
  start: (kind: TrackKind) => Promise<void>;
  pauseNow: () => void;
  resumeNow: () => void;
  /** Stop GPS and hand back the totals; the caller saves, then calls `clear`. */
  finish: () => Promise<FinishedSession | null>;
  discard: () => Promise<void>;
  clear: () => void;
}

const LiveTrackingContext = createContext<LiveTrackingValue | null>(null);

/**
 * Keeps the live session in step with its file. Installs without the
 * background step counter run the older sensor here instead, which only
 * counts while the app is in the foreground.
 */
export function LiveTrackingProvider({ children }: { children: ReactNode }) {
  const profiles = useOptionalProfiles();
  const profileId = profiles?.activeProfile.id ?? 'default';
  const [stored, setStored] = useState<LiveSession | null>(readSession);
  const [recording, setRecording] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [segment, setSegment] = useState(0);
  // Latest count of the current sensor subscription (for reading only).
  const segmentRef = useRef(0);
  // Set while finishing/discarding: the session is ending, so the sensor cleanup must not write to it.
  const endingRef = useRef(false);
  const [appActive, setAppActive] = useState(AppState.currentState !== 'background');

  // GPS is known to be running. Not assumed on reopening: after Android stopped the app, steps
  // taken since then would otherwise be added to a session that had already ended.
  const confirmedRef = useRef(false);

  const refresh = useCallback(() => {
    setStored(confirmedRef.current ? updateSession((s) => countSteps(s, readStepTotal())) : readSession());
  }, []);

  useEffect(() => {
    fixListeners.add(refresh);
    const sub = AppState.addEventListener('change', (s) => {
      setAppActive(s !== 'background');
      if (s === 'active') refresh();
    });
    return () => {
      fixListeners.delete(refresh);
      sub.remove();
    };
  }, [refresh]);

  const mine = stored && stored.profileId === profileId ? stored : null;

  // Tapping the live notification opens the tracking screen.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      if (isLiveTrackingNotification(r.notification.request.content.data)) router.push('/track');
    });
    return () => sub.remove();
  }, []);

  // Was GPS still running when we (re)opened?
  useEffect(() => {
    if (!mine) return;
    let alive = true;
    void isRecording().then((r) => {
      if (!alive) return;
      setRecording(r);
      confirmedRef.current = r;
      // Android stopped the app mid-session: don't leave a frozen counter in the shade.
      if (!r) void hideLiveNotification();
    });
    return () => {
      alive = false;
    };
  }, [mine?.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tick once a second while there's a session.
  useEffect(() => {
    if (!mine) return;
    const t = setInterval(() => {
      setNow(Date.now());
      refresh();
    }, 1000);
    return () => clearInterval(t);
  }, [mine?.startedAt, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = !!mine && mine.status === 'active' && recording;
  const counting = active && appActive && !countsInBackground;

  // No fixes means the GPS task doesn't run, so the notification wouldn't change by itself:
  // update it here when the signal goes (and when it comes back).
  const lost = !!mine && recording && isGpsLost(mine, now);
  const lostRef = useRef(false);
  useEffect(() => {
    if (lost === lostRef.current) return;
    lostRef.current = lost;
    const s = readSession();
    if (s && recording) void showLiveNotification(s, Date.now(), true);
  }, [lost, recording]);
  useEffect(() => {
    if (!counting) return;
    // Each subscription counts from zero; its total is folded into the session exactly once, on cleanup.
    let local = 0;
    let sub: { remove: () => void } | null = null;
    try {
      sub = Pedometer.watchStepCount((r) => {
        local = r.steps;
        segmentRef.current = local;
        setSegment(local);
      });
    } catch {
      sub = null;
    }
    return () => {
      sub?.remove();
      segmentRef.current = 0;
      setSegment(0);
      if (local > 0 && !endingRef.current) setStored(updateSession((s) => ({ ...s, steps: s.steps + local })));
    };
  }, [counting]);

  const start = useCallback(
    async (kind: TrackKind) => {
      const s = await startTracking(profileId, kind);
      endingRef.current = false;
      confirmedRef.current = true;
      setRecording(true);
      setNow(Date.now());
      setStored(s);
    },
    [profileId],
  );

  // The step-sensor effect's cleanup commits the current segment when counting stops.
  const pauseNow = useCallback(() => {
    const next = updateSession((s) => pause(confirmedRef.current ? countSteps(s, readStepTotal()) : s, Date.now()));
    setStored(next);
    if (next) void showLiveNotification(next, Date.now(), true);
  }, []);

  const resumeNow = useCallback(() => {
    const next = updateSession((s) => countSteps(resume(s, Date.now()), readStepTotal()));
    setStored(next);
    if (next) void showLiveNotification(next, Date.now(), true);
  }, []);

  const finish = useCallback(async (): Promise<FinishedSession | null> => {
    endingRef.current = true;
    const live = segmentRef.current;
    if (confirmedRef.current) updateSession((s) => countSteps(s, readStepTotal()));
    confirmedRef.current = false;
    await stopTracking();
    setRecording(false);
    const s = readSession();
    if (!s) return null;
    // A paused session ends when it was paused; one Android stopped ends at the last GPS fix heard.
    const endedAt = s.pausedAt ?? (!recording ? (s.lastSeenAt ?? s.last?.t ?? Date.now()) : Date.now());
    return {
      kind: s.kind,
      startedAt: s.startedAt,
      endedAt,
      movingMs: movingMs(s, endedAt),
      distanceM: s.distanceM,
      sensorSteps: s.steps + live,
      screenOffSteps: stepsAreLive(s),
      route: s.route ?? [],
    };
  }, [recording]);

  const discard = useCallback(async () => {
    endingRef.current = true;
    confirmedRef.current = false;
    await discardTracking();
    setStored(null);
  }, []);

  const clear = useCallback(() => {
    clearSession();
    setStored(null);
  }, []);

  const value = useMemo<LiveTrackingValue>(
    () => ({
      session: mine,
      otherAccountSession: !!stored && !mine,
      interrupted: !!mine && !recording,
      steps: (mine?.steps ?? 0) + segment,
      countingSteps: countsInBackground ? active : counting,
      gpsLost: lost,
      now,
      start,
      pauseNow,
      resumeNow,
      finish,
      discard,
      clear,
    }),
    [mine, stored, recording, segment, active, counting, lost, now, start, pauseNow, resumeNow, finish, discard, clear],
  );

  return <LiveTrackingContext value={value}>{children}</LiveTrackingContext>;
}

export function useLiveTracking(): LiveTrackingValue {
  const ctx = use(LiveTrackingContext);
  if (!ctx) throw new Error('useLiveTracking must be used within <LiveTrackingProvider>');
  return ctx;
}

export function useOptionalLiveTracking(): LiveTrackingValue | null {
  return use(LiveTrackingContext);
}
