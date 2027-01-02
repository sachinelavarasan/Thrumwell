import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactNode } from 'react';
import { Linking, Platform } from 'react-native';

import ActivityScreen from '@/app/(tabs)/activity';
import TrackScreen from '@/app/track';
import { LiveTrackingProvider } from '@/features/tracking/live-tracking';
import { readSession, type LocationFix } from '@/features/tracking/session';
import { resetFileSystem } from '@/test/mocks/expo-file-system';
import { notif, resetNotifications } from '@/test/mocks/expo-notifications';
import { hc, resetHealthConnect } from '@/test/mocks/health-connect';

import { createTestDatabase, createWrapper } from './render';

// ── native module fakes (hoisted by jest) ──
const mockLoc = {
  granted: true,
  canAskAgain: true,
  services: true,
  started: false,
  startCalls: [] as unknown[],
};
const mockSteps: { cb: ((r: { steps: number }) => void) | null; subs: number } = { cb: null, subs: 0 };

// defineTask runs while modules load, before this file's variables exist: the mock keeps the executor.
jest.mock('expo-task-manager', () => {
  const tasks: Record<string, (body: unknown) => Promise<unknown>> = {};
  return {
    tasks,
    defineTask: (name: string, fn: (body: unknown) => Promise<unknown>) => {
      tasks[name] = fn;
    },
  };
});
const runTask = (body: unknown) => {
  const { tasks } = jest.requireMock<{ tasks: Record<string, (b: unknown) => Promise<unknown>> }>('expo-task-manager');
  return Object.values(tasks)[0]!(body);
};
jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getForegroundPermissionsAsync: async () => ({ granted: false, canAskAgain: mockLoc.canAskAgain }),
  requestForegroundPermissionsAsync: async () => ({ granted: mockLoc.granted, canAskAgain: mockLoc.canAskAgain }),
  hasServicesEnabledAsync: async () => mockLoc.services,
  startLocationUpdatesAsync: async (_t: string, opts: unknown) => {
    mockLoc.startCalls.push(opts);
    mockLoc.started = true;
  },
  stopLocationUpdatesAsync: async () => {
    mockLoc.started = false;
  },
  hasStartedLocationUpdatesAsync: async () => mockLoc.started,
}));
jest.mock('expo-sensors', () => ({
  Pedometer: {
    isAvailableAsync: async () => true,
    getPermissionsAsync: async () => ({ granted: true }),
    requestPermissionsAsync: async () => ({ granted: true }),
    watchStepCount: (cb: (r: { steps: number }) => void) => {
      mockSteps.cb = cb;
      mockSteps.subs += 1;
      return {
        remove: () => {
          mockSteps.cb = null;
        },
      };
    },
  },
}));

const mockBattery = { optimized: false };
jest.mock('expo-battery', () => ({ isBatteryOptimizationEnabledAsync: async () => mockBattery.optimized }));

const T0 = Date.UTC(2026, 11, 11, 7, 0, 0);
/** expo-router's test renderer uses fake timers, so the clock is the fake system time. */
function installClock(ms: number) {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(ms);
}

/** Move the clock to `ms`, letting the screen's once-a-second tick run so what's shown is current. */
function setClock(ms: number) {
  jest.setSystemTime(ms - 1000);
  act(() => jest.advanceTimersByTime(1000));
}

function onboardedDb() {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const body = { sex: 'female' as const, birthYear, heightCm: 165, activityLevel: 'light' as const };
  const plan = suggestPlan({ ...body, weightKg: 60, goalType: 'maintain' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Meena', ...body },
    goal: { goalType: 'maintain', startWeightKg: 60, targetWeightKg: null, ...plan, targetsSource: 'suggested' },
    weightKg: 60,
  });
  return handle;
}

function mount(initialUrl: string, setup?: (h: ReturnType<typeof onboardedDb>) => void) {
  const handle = onboardedDb();
  setup?.(handle);
  const { Wrapper } = createWrapper(handle);
  function All({ children }: { children: ReactNode }) {
    return (
      <Wrapper>
        <LiveTrackingProvider>{children}</LiveTrackingProvider>
      </Wrapper>
    );
  }
  renderRouter({ '(tabs)/activity': ActivityScreen, track: TrackScreen }, { initialUrl, wrapper: All });
  return handle;
}

/** Deliver GPS fixes the way the background task would. ~111 m per step north, 1 per minute. */
async function deliverFixes(from: number, to: number) {
  const locations: LocationFix[] = [];
  for (let i = from; i <= to; i++) {
    locations.push({ coords: { latitude: 13 + i * 0.001, longitude: 80, accuracy: 5 }, timestamp: T0 + i * 60_000 });
  }
  await act(async () => {
    await runTask({ data: { locations }, error: null, executionInfo: { eventId: '1', taskName: 't' } });
  });
}

beforeEach(() => {
  resetFileSystem();
  resetNotifications();
  resetHealthConnect();
  Object.assign(mockLoc, { granted: true, canAskAgain: true, services: true, started: false, startCalls: [] });
  mockSteps.cb = null;
  mockSteps.subs = 0;
  mockBattery.optimized = false;
  installClock(T0);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('live walk/run tracking', () => {
  it('records a walk with GPS and steps, pauses, and saves it as a cardio workout', async () => {
    const handle = mount('/track');
    fireEvent.press(await screen.findByRole('button', { name: 'Start walk' }));

    expect(await screen.findByText('Finding GPS…')).toBeTruthy();
    // Started as a foreground service, so no background-location permission is needed.
    expect(mockLoc.startCalls[0]).toMatchObject({ foregroundService: { notificationTitle: 'Tracking your walk' } });
    expect(readSession()).toMatchObject({ kind: 'walk', status: 'active', profileId: 'default' });

    await deliverFixes(0, 5); // ~556 m over 5 min
    expect(await screen.findByText('Recording')).toBeTruthy();
    expect(screen.getByText('0.56')).toBeTruthy();

    await waitFor(() => expect(mockSteps.cb).not.toBeNull());
    act(() => mockSteps.cb!({ steps: 700 }));
    expect(screen.getByText('700')).toBeTruthy();

    // Pause: sensor stops and its steps are kept; distance doesn't grow.
    setClock(T0 + 5 * 60_000);
    fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(await screen.findByText('Paused')).toBeTruthy();
    await waitFor(() => expect(readSession()?.steps).toBe(700));
    // The live counter in the notification shade shows the pause right away.
    await waitFor(() =>
      expect(notif.presented.get('live-tracking')?.content).toMatchObject({
        title: 'Walk · 0.56 km',
        body: 'Paused · 5:00 moving · 9:00 /km',
      }),
    );
    await deliverFixes(20, 21);
    expect(readSession()!.distanceM).toBeCloseTo(556, -1);

    // Resume 2 minutes later and walk 5 more minutes.
    setClock(T0 + 7 * 60_000);
    fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    await waitFor(() => expect(mockSteps.subs).toBe(2));
    await deliverFixes(7, 12);
    act(() => mockSteps.cb!({ steps: 650 }));
    expect(screen.getByText('1,350')).toBeTruthy();

    setClock(T0 + 12 * 60_000);
    fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Finish and save' }));
    expect(await screen.findByText('Walk saved')).toBeTruthy();
    expect(screen.getByRole('image', { name: /Route map/ })).toBeTruthy();

    // Saved: 10 moving minutes (12 − 2 paused), ~1.11 km, steps in the notes; session cleared, GPS stopped.
    const [w] = handle.repositories.workouts.recent(1);
    expect(w).toMatchObject({ type: 'cardio', durationMin: 10 });
    expect(handle.repositories.workouts.get(w!.id)!.source).toBe('tracked'); // read-only from here
    // The route is kept on the device: two stretches (the pause isn't drawn), each a straight line north.
    const route = handle.repositories.workouts.route(w!.id)!;
    expect(route.map((seg) => seg.length)).toEqual([2, 2]);
    expect(route[0]![0]!.lat).toBeCloseTo(13, 4);
    expect(w!.distanceKm).toBeCloseTo(1.11, 1);
    expect(w!.notes).toBe('Tracked live · 1,350 steps (while the app was open)');
    expect(w!.estCalories).toBeGreaterThan(0);
    expect(readSession()).toBeNull();
    expect(mockLoc.started).toBe(false);
    expect(notif.presented.has('live-tracking')).toBe(false);
  });

  it('adds Health Connect steps and heart rate for the session when it is connected', async () => {
    const handle = mount('/track?kind=run', (h) => h.repositories.settings.set('healthConnectEnabled', true));
    hc.granted = ['Steps', 'HeartRate'].map((recordType) => ({ accessType: 'read', recordType }));
    hc.window = { steps: 2400, bpm: 148 };
    jest.replaceProperty(Platform, 'OS', 'android'); // Health Connect is Android-only

    fireEvent.press(await screen.findByRole('button', { name: 'Start run' }));
    await screen.findByText('Finding GPS…');
    await deliverFixes(0, 20);
    await waitFor(() => expect(mockSteps.cb).not.toBeNull());
    act(() => mockSteps.cb!({ steps: 300 })); // only while the screen was on

    setClock(T0 + 20 * 60_000);
    fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Finish and save' }));
    expect(await screen.findByText('Run saved')).toBeTruthy();
    expect(screen.getByText(/2,400 steps · avg 148 bpm/)).toBeTruthy();

    const [w] = handle.repositories.workouts.recent(1);
    expect(w!.notes).toBe('Tracked live · 2,400 steps (Health Connect)');
    const detail = handle.repositories.workouts.get(w!.id)!;
    expect(JSON.stringify(detail)).toContain('148');
  });

  it('opens the tracking screen from the live notification', async () => {
    mount('/(tabs)/activity');
    await screen.findByRole('button', { name: 'Start run' });
    act(() => {
      for (const l of notif.responseListeners) l({ notification: { request: { content: { data: { kind: 'live-tracking' } } } } });
    });
    expect(await screen.findByRole('button', { name: 'Start walk' })).toBeTruthy();
  });

  it('suggests unrestricted battery use on phones that may stop tracking', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mockBattery.optimized = true;
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    mount('/track');
    expect(await screen.findByText('Your phone may stop tracking to save battery')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open battery settings' }));
    expect(openSettings).toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('Your phone may stop tracking to save battery')).toBeNull();
  });

  it('shows no battery tip when the app already runs unrestricted', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mount('/track');
    await screen.findByRole('button', { name: 'Start walk' });
    await act(async () => {});
    expect(screen.queryByText('Your phone may stop tracking to save battery')).toBeNull();
  });

  it('explains when location is refused, and starts nothing', async () => {
    mockLoc.granted = false;
    mount('/track');
    fireEvent.press(await screen.findByRole('button', { name: 'Start walk' }));
    expect(await screen.findByText('Location is needed to measure distance and pace.')).toBeTruthy();
    expect(mockLoc.started).toBe(false);
    expect(readSession()).toBeNull();
  });

  it('points to system settings when location is blocked', async () => {
    mockLoc.granted = false;
    mockLoc.canAskAgain = false;
    mount('/track?kind=run');
    fireEvent.press(await screen.findByRole('button', { name: 'Start run' }));
    expect(await screen.findByRole('button', { name: 'Open settings' })).toBeTruthy();
  });

  it('says sessions save after a minute, and warns before discarding a shorter one', async () => {
    const handle = mount('/track');
    expect(await screen.findByText(/Sessions of at least a minute are saved/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Start walk' }));
    await screen.findByText('Finding GPS…');
    setClock(T0 + 24_000);
    expect(await screen.findByText('Saves after 1:00 · 0:36 to go')).toBeTruthy();
    // Under a minute the main button discards; there is no Finish yet.
    expect(screen.queryByRole('button', { name: 'Finish' })).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    expect(await screen.findByText('Too short to save')).toBeTruthy();
    expect(screen.getByText(/Only 0:24 recorded so far/)).toBeTruthy();

    // Keep going: nothing is lost.
    fireEvent.press(screen.getByRole('button', { name: 'Keep going' }));
    expect(readSession()).not.toBeNull();
    expect(mockLoc.started).toBe(true);

    // Past a minute: the countdown goes and Finish appears.
    setClock(T0 + 61_000);
    expect(await screen.findByRole('button', { name: 'Finish' })).toBeTruthy();
    expect(screen.queryByText(/to go$/)).toBeNull();

    // Discarding from the shorter state: the dialog's Discard.
    setClock(T0 + 30_000);
    fireEvent.press(await screen.findByRole('button', { name: 'Discard' }));
    await screen.findByText('Too short to save');
    const discards = screen.getAllByRole('button', { name: 'Discard' });
    fireEvent.press(discards[discards.length - 1]!);
    await waitFor(() => expect(readSession()).toBeNull());
    expect(handle.repositories.workouts.recent(1)).toHaveLength(0);
    expect(mockLoc.started).toBe(false);
  });

  it('warns when the GPS signal is lost, then recovers with the next fix', async () => {
    mount('/track?kind=run');
    fireEvent.press(await screen.findByRole('button', { name: 'Start run' }));
    await screen.findByText('Finding GPS…');
    await deliverFixes(0, 2); // last fix at 2:00
    setClock(T0 + 2 * 60_000);
    expect(await screen.findByText('Recording')).toBeTruthy();

    // Location switched off: nothing arrives for 25 s.
    setClock(T0 + 2 * 60_000 + 25_000);
    expect(await screen.findByText('GPS signal lost')).toBeTruthy();
    expect(screen.getByText('No GPS signal')).toBeTruthy();
    await waitFor(() => expect(notif.presented.get('live-tracking')?.content.body).toMatch(/^No GPS signal · 2:25 moving/));

    // Back on: the next fix clears it.
    await deliverFixes(3, 3);
    setClock(T0 + 3 * 60_000);
    expect(await screen.findByText('Recording')).toBeTruthy();
    expect(screen.queryByText('GPS signal lost')).toBeNull();
    expect(readSession()!.distanceM).toBeGreaterThan(300); // the stretch across the gap still counts
  });

  it('shows the session on the Activity tab and offers to save one Android interrupted', async () => {
    mount('/track?kind=run');
    fireEvent.press(await screen.findByRole('button', { name: 'Start run' }));
    await screen.findByText('Finding GPS…');
    await deliverFixes(0, 3);
    // Android killed the app: GPS is no longer running.
    mockLoc.started = false;
    screen.unmount();

    mount('/(tabs)/activity');
    expect(await screen.findByRole('button', { name: /Run in progress, Stopped — tap to save/ })).toBeTruthy();
  });
});
