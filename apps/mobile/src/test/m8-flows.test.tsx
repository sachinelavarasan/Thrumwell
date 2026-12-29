import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { seedExerciseId } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { render } from '@testing-library/react-native';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import ActivityScreen from '@/app/(tabs)/activity';
import HealthSettingsScreen from '@/app/settings/health';
import RemindersScreen from '@/app/settings/reminders';
import WorkoutDetailScreen from '@/app/workout/[workoutId]';
import { AppTasks } from '@/features/background/app-tasks';
import { todayLocal } from '@/features/food/format';

import { hc, resetHealthConnect } from './mocks/health-connect';
import { notif, resetNotifications } from './mocks/expo-notifications';
import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/activity': ActivityScreen,
  'settings/reminders': RemindersScreen,
  'settings/health': HealthSettingsScreen,
  'workout/[workoutId]': WorkoutDetailScreen,
};

function onboardedDb() {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const body = { sex: 'female' as const, birthYear, heightCm: 168, activityLevel: 'moderate' as const };
  const plan = suggestPlan({ ...body, weightKg: 65, goalType: 'maintain' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Asha', ...body },
    goal: { goalType: 'maintain', startWeightKg: 65, targetWeightKg: 65, ...plan, targetsSource: 'suggested' },
    weightKg: 65,
  });
  return handle;
}

const allRead = () => hc.allow.map((recordType) => ({ accessType: 'read' as const, recordType }));
const todayAt = (h: number, m = 0) => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).toISOString();
};

// Pin the clock (Date only; timers stay real) so "today at 18:00" is in the past.
const ONLY_DATE = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: [...ONLY_DATE], now: new Date(2026, 11, 10, 21, 0) });
  resetNotifications();
  resetHealthConnect();
  jest.replaceProperty(Platform, 'OS', 'android');
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('reminders', () => {
  it('turns a reminder on after permission and schedules each time', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    notif.granted = false;
    renderRouter(routes, { initialUrl: '/settings/reminders', wrapper: Wrapper });

    fireEvent(await screen.findByLabelText('Meal logging reminders'), 'valueChange', true);
    await waitFor(() => expect(handle.repositories.reminders.getAll().meals.enabled).toBe(true));
    expect(notif.prompts).toBe(1);
    await waitFor(() => expect(notif.scheduled).toHaveLength(2));

    fireEvent.press(screen.getByRole('button', { name: 'Add a time to Meal logging' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Add 8 AM' }));
    await waitFor(() => expect(handle.repositories.reminders.getAll().meals.times).toEqual(['08:00', '13:00', '21:00']));
    await waitFor(() => expect(notif.scheduled).toHaveLength(3));
    await screen.findByRole('button', { name: 'Remove 8 AM from Meal logging' });

    fireEvent.press(screen.getByRole('button', { name: 'Remove 9 PM from Meal logging' }));
    await waitFor(() => expect(handle.repositories.reminders.getAll().meals.times).toEqual(['08:00', '13:00']));
    await waitFor(() => expect(notif.scheduled.map((n) => n.content.data?.time).sort()).toEqual(['08:00', '13:00']));

    fireEvent(screen.getByLabelText('Meal logging reminders'), 'valueChange', false);
    await waitFor(() => expect(notif.scheduled).toHaveLength(0));
    expect(handle.repositories.reminders.getAll().meals.times).toEqual(['08:00', '13:00']);
  });

  it('keeps the reminder off and explains when notifications are refused', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    notif.granted = false;
    notif.answer = false;
    renderRouter(routes, { initialUrl: '/settings/reminders', wrapper: Wrapper });

    fireEvent(await screen.findByLabelText('Workout reminders'), 'valueChange', true);
    expect(await screen.findByText('Allow notifications when asked to turn reminders on.')).toBeTruthy();
    expect(handle.repositories.reminders.getAll().workout.enabled).toBe(false);
    expect(screen.queryByRole('button', { name: 'Open system settings' })).toBeNull();

    notif.canAskAgain = false;
    fireEvent(screen.getByLabelText('Workout reminders'), 'valueChange', true);
    expect(await screen.findByRole('button', { name: 'Open system settings' })).toBeTruthy();
    expect(notif.prompts).toBe(1);
    expect(notif.scheduled).toHaveLength(0);
  });
});

describe('Health Connect settings', () => {
  it('explains when Health Connect is not installed', async () => {
    hc.status = 1;
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/settings/health', wrapper: Wrapper });
    expect(await screen.findByText('Health Connect isn’t available')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Play Store' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect Health Connect' })).toBeNull();
  });

  it('connects, imports, matches a manual workout, and removes imported data', async () => {
    const handle = onboardedDb();
    const { repositories: repos } = handle;
    // A run the user logged by hand around the same time as the watch session.
    repos.workouts.createCardio({
      exerciseId: seedExerciseId('running'),
      startedAt: Date.parse(todayAt(7, 5)),
      durationMin: 35,
      intensity: 'moderate',
      bodyweightKg: 65,
    });
    hc.days = [{ date: todayLocal(), steps: 9120, distanceKm: 7.4, activeKcal: 420 }];
    hc.sessions = [
      { id: 'run-1', exerciseType: 56, startTime: todayAt(7), endTime: todayAt(7, 40), distanceKm: 6.2, kcal: 360 },
      { id: 'lift-1', exerciseType: 70, startTime: todayAt(18), endTime: todayAt(18, 50) },
    ];
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/health', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Connect Health Connect' }));
    expect(await screen.findByText(/1 new workout, 1 matched to a workout you logged/)).toBeTruthy();
    expect(hc.requests).toBe(1);
    expect(repos.settings.get('healthConnectEnabled')).toBe(true);
    expect(screen.getByLabelText('Steps: allowed')).toBeTruthy();
    expect(await screen.findByText(/1 workout and 1 day of activity/)).toBeTruthy();

    const imported = repos.workouts.byDate(todayLocal()).filter((w) => w.source === 'health_connect');
    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({ type: 'strength', title: 'Strength training' });
    expect(repos.activity.day(todayLocal())).toMatchObject({ steps: 9120, activeKcal: 420 });

    hc.failReads = true;
    fireEvent.press(screen.getByRole('button', { name: 'Sync now' }));
    expect(await screen.findByText('Sync failed')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Remove imported data' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(repos.health.summary()).toMatchObject({ workouts: 0, days: 0 }));
    expect(repos.workouts.byDate(todayLocal())).toHaveLength(1); // the manual run stays
  });

  it('stays off when every permission is declined', async () => {
    hc.allow = [];
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/health', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Connect Health Connect' }));
    expect(await screen.findByText('No permissions were allowed, so nothing will be imported.')).toBeTruthy();
    expect(handle.repositories.settings.get('healthConnectEnabled')).toBe(false);
  });
});

describe('imported data in the app', () => {
  it('shows today’s Health Connect totals on the Activity tab', async () => {
    const handle = onboardedDb();
    handle.repositories.settings.set('healthConnectEnabled', true);
    handle.repositories.health.setDaily(todayLocal(), { steps: 8432, distanceKm: 6.15, activeKcal: 377 });
    const { Wrapper, queryClient } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/activity', wrapper: Wrapper });
    expect(await screen.findByText('8,432')).toBeTruthy();
    expect(screen.getByText('6.2')).toBeTruthy();
    expect(screen.getByText('377')).toBeTruthy();
    expect(screen.getByLabelText('Distance: 6.2 km, no goal set')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Set daily activity goals' })).toBeTruthy();

    handle.repositories.settings.set('dailyStepsGoal', 10000);
    handle.repositories.settings.set('dailyDistanceGoalKm', 8);
    handle.repositories.settings.set('dailyActiveKcalGoal', 300);
    await queryClient.invalidateQueries();
    expect(await screen.findByLabelText('Steps: 8,432 of 10,000, 84 percent of goal')).toBeTruthy();
    expect(screen.getByLabelText('Distance: 6.2 of 8 km, 76 percent of goal')).toBeTruthy();
    expect(screen.getByLabelText('Active energy: 377 of 300 kcal, 125 percent of goal')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Set daily activity goals' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeTruthy();
  });

  it('prompts to connect when Health Connect is off', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/activity', wrapper: Wrapper });
    expect(await screen.findByRole('button', { name: 'Set up Health Connect' })).toBeTruthy();
  });

  it('shows imported workouts read-only, and deleting one dismisses it', async () => {
    const handle = onboardedDb();
    const { repositories: repos } = handle;
    const start = Date.parse(todayAt(6, 30));
    repos.health.importSession({
      externalId: 'walk-1',
      startedAt: start,
      endedAt: start + 45 * 60_000,
      type: 'cardio',
      exerciseId: seedExerciseId('walking'),
      title: null,
      distanceKm: 3.8,
      avgHeartRate: 104,
      kcal: 190,
    });
    const [w] = repos.workouts.byDate(todayLocal());
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/workout/${w!.id}`, wrapper: Wrapper });

    expect(await screen.findByText(/From Health Connect/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit workout' })).toBeNull();
    expect(screen.getByLabelText('Distance: 3.8 km')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Delete workout' }));
    expect(await screen.findByText(/won't be imported again/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(repos.workouts.byDate(todayLocal())).toHaveLength(0));
    expect(
      repos.health.importSession({
        externalId: 'walk-1',
        startedAt: start,
        endedAt: start + 45 * 60_000,
        type: 'cardio',
        exerciseId: seedExerciseId('walking'),
        title: null,
        distanceKm: 3.8,
        avgHeartRate: 104,
        kcal: 190,
      }),
    ).toBe('dismissed');
  });
});

describe('background tasks', () => {
  it('re-arms reminders and auto-syncs Health Connect when stale', async () => {
    const handle = onboardedDb();
    const { repositories: repos } = handle;
    repos.reminders.set('weigh_in', { enabled: true });
    repos.settings.set('healthConnectEnabled', true);
    hc.granted = allRead();
    hc.days = [{ date: todayLocal(), steps: 4000 }];

    let onChange: ((s: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      onChange = listener as (s: AppStateStatus) => void;
      return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
    });

    const { Wrapper } = createWrapper(handle);
    render(<AppTasks />, { wrapper: Wrapper });

    await waitFor(() => expect(notif.scheduled.map((n) => n.content.data?.reminder)).toEqual(['weigh_in']));
    await waitFor(() => expect(repos.settings.get('healthLastSyncAt')).toBeGreaterThan(0));
    expect(repos.activity.day(todayLocal()).steps).toBe(4000);

    // Foregrounding again right away doesn't hit Health Connect a second time.
    const last = repos.settings.get('healthLastSyncAt');
    hc.days = [{ date: todayLocal(), steps: 5000 }];
    await act(async () => onChange?.('active'));
    expect(repos.settings.get('healthLastSyncAt')).toBe(last);
    expect(repos.activity.day(todayLocal()).steps).toBe(4000);
  });

  it('does nothing with Health Connect when it is off', async () => {
    const handle = onboardedDb();
    hc.granted = allRead();
    hc.days = [{ date: todayLocal(), steps: 4000 }];
    const { Wrapper } = createWrapper(handle);
    render(<AppTasks />, { wrapper: Wrapper });
    await act(async () => {});
    expect(handle.repositories.settings.get('healthLastSyncAt')).toBe(0);
    expect(handle.repositories.activity.day(todayLocal()).steps).toBeNull();
  });
});
