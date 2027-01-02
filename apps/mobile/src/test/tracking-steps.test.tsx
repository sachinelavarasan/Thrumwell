import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { LiveTrackingProvider, useLiveTracking } from '@/features/tracking/live-tracking';
import { newSession, readSession, writeSession } from '@/features/tracking/session';
import { resetFileSystem } from '@/test/mocks/expo-file-system';
import { notif, resetNotifications } from '@/test/mocks/expo-notifications';

/** An install that has the background step counter. */
const mockCounter = { total: 5000 as number | null, recording: true };
jest.mock('@/services/step-counter', () => ({
  countsInBackground: true,
  readStepTotal: () => mockCounter.total,
  stopStepCounter: () => {},
}));
const mockShade = { native: false, up: true, shown: [] as string[] };
jest.mock('@/services/tracking-notification', () => ({
  get canUpdateTrackingNotification() {
    return mockShade.native;
  },
  updateTrackingNotification: (title: string, body: string) => {
    if (mockShade.up) mockShade.shown.push(`${title} | ${body}`);
    return mockShade.up;
  },
}));
jest.mock('expo-task-manager', () => {
  const tasks: Record<string, (body: unknown) => Promise<unknown>> = {};
  return { tasks, defineTask: (name: string, fn: (body: unknown) => Promise<unknown>) => (tasks[name] = fn) };
});
jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  hasStartedLocationUpdatesAsync: async () => mockCounter.recording,
  stopLocationUpdatesAsync: async () => {},
}));
jest.mock('expo-sensors', () => ({
  Pedometer: {
    watchStepCount: () => {
      throw new Error('the foreground-only sensor must not run as well');
    },
  },
}));

const T0 = Date.UTC(2026, 11, 11, 7, 0, 0);
const Steps = () => <Text>{`steps ${useLiveTracking().steps}`}</Text>;
const show = () =>
  render(
    <LiveTrackingProvider>
      <Steps />
    </LiveTrackingProvider>,
  );

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(T0);
  resetFileSystem();
  resetNotifications();
  mockCounter.total = 5000;
  mockCounter.recording = true;
  Object.assign(mockShade, { native: false, up: true, shown: [] });
  writeSession({ ...newSession('default', 'walk', T0), steps: 40, stepBase: 4990 });
});
afterEach(() => {
  jest.useRealTimers();
});

it('puts new steps in the notification from the background task, with no screen open', async () => {
  const { tasks } = jest.requireMock<{ tasks: Record<string, (b: unknown) => Promise<unknown>> }>('expo-task-manager');
  mockCounter.total = 6190;
  const coords = { latitude: 13, longitude: 80, accuracy: 5, speed: 1.4 };
  await Object.values(tasks)[0]!({ data: { locations: [{ coords, timestamp: T0 + 1000 }] }, error: null });
  expect(readSession()!.steps).toBe(1240);
  expect(notif.presented.get('live-tracking')?.content.title).toBe('Walk · 0.00 km · 1,240 steps');
});

it('writes into the one GPS notification when it can, and keeps trying until that is up', async () => {
  const { tasks } = jest.requireMock<{ tasks: Record<string, (b: unknown) => Promise<unknown>> }>('expo-task-manager');
  const fixAt = (s: number) => {
    jest.setSystemTime(T0 + s * 1000);
    const coords = { latitude: 13, longitude: 80, accuracy: 5, speed: 1.4 };
    return Object.values(tasks)[0]!({ data: { locations: [{ coords, timestamp: T0 + s * 1000 }] }, error: null });
  };
  Object.assign(mockShade, { native: true, up: false });
  await fixAt(20);
  expect(mockShade.shown).toEqual([]);
  mockShade.up = true;
  await fixAt(21);
  expect(mockShade.shown).toEqual(['Walk · 0.00 km · 50 steps | 0:21 moving · saves after 1:00']);
  // No second notification beside it.
  expect(notif.presented.size).toBe(0);
});

it('counts on screen from the same number', async () => {
  await show();
  await act(async () => {});
  await act(async () => jest.advanceTimersByTime(1000));
  expect(screen.getByText('steps 50')).toBeTruthy();
  mockCounter.total = 5025;
  await act(async () => jest.advanceTimersByTime(1000));
  expect(screen.getByText('steps 75')).toBeTruthy();
});

it('does not add steps taken after Android stopped the app', async () => {
  mockCounter.recording = false;
  mockCounter.total = 9000;
  await show();
  await act(async () => {});
  await act(async () => jest.advanceTimersByTime(3000));
  expect(screen.getByText('steps 40')).toBeTruthy();
  expect(readSession()!.steps).toBe(40);
});
