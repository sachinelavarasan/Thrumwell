import { seedExerciseId } from '@thrumwell/db';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

import { syncedAgo } from '@/features/health/format';
import { HealthError, syncHealthConnect } from '@/services/health/health-connect';
import { classifyExercise, mapSession, syncDays, syncWindowStart, windowDates } from '@/services/health/mapping';
import { ensureNotificationPermission, formatReminderTime, syncReminders } from '@/services/notifications/reminders';
import { createTestDatabase } from '@/test/render';
import { hc, resetHealthConnect } from '@/test/mocks/health-connect';
import { notif, resetNotifications } from '@/test/mocks/expo-notifications';

const off = { enabled: false, times: ['09:00'] };
const settings = (
  over: Partial<Record<'meals' | 'weigh_in' | 'water' | 'workout', { enabled: boolean; times: string[] }>> = {},
) => ({
  meals: off,
  weigh_in: off,
  water: off,
  workout: off,
  ...over,
});

describe('health mapping', () => {
  it('classifies Health Connect exercise types', () => {
    expect(classifyExercise(56)).toEqual({ type: 'cardio', slug: 'running' });
    expect(classifyExercise(70)).toEqual({ type: 'strength' });
    expect(classifyExercise(9999)).toEqual({ type: 'cardio', slug: 'other_cardio' });
  });

  it('maps a run with measured calories, distance and heart rate', () => {
    const s = mapSession(
      { id: 'hc-1', exerciseType: 56, startTime: '2026-12-01T07:00:00.000Z', endTime: '2026-12-01T07:30:00.000Z' },
      { distanceKm: 5.2, avgHeartRate: 151, activeKcal: 340, bodyweightKg: 70 },
    );
    expect(s).toMatchObject({
      externalId: 'hc-1',
      type: 'cardio',
      exerciseId: seedExerciseId('running'),
      distanceKm: 5.2,
      avgHeartRate: 151,
      kcal: 340,
      title: null,
    });
  });

  it('estimates calories when Health Connect has none, and labels strength sessions', () => {
    const run = mapSession(
      { id: 'a', exerciseType: 56, startTime: '2026-12-01T07:00:00.000Z', endTime: '2026-12-01T07:30:00.000Z' },
      { distanceKm: 0, avgHeartRate: 0, activeKcal: null, bodyweightKg: 70 },
    );
    expect(run.kcal).toBeGreaterThan(200);
    expect(run.distanceKm).toBeNull();
    expect(run.avgHeartRate).toBeNull();

    const lift = mapSession(
      { id: 'b', exerciseType: 81, startTime: '2026-12-01T17:00:00.000Z', endTime: '2026-12-01T18:00:00.000Z' },
      { distanceKm: null, avgHeartRate: null, activeKcal: 0, bodyweightKg: 80 },
    );
    expect(lift).toMatchObject({ type: 'strength', exerciseId: null, title: 'Weightlifting' });
    expect(lift.kcal).toBeGreaterThan(0);
  });

  it('works out the sync window', () => {
    const now = new Date(2026, 11, 10, 15, 0).getTime();
    expect(syncDays(now, 0)).toBe(30);
    expect(syncDays(now, now - 60_000)).toBe(2);
    expect(syncDays(now, now - 5 * 86_400_000)).toBe(6);
    expect(syncDays(now, now - 90 * 86_400_000)).toBe(30);
    const from = syncWindowStart(now, 2);
    expect(new Date(from)).toEqual(new Date(2026, 11, 9));
    expect(windowDates(from, now)).toEqual(['2026-12-09', '2026-12-10']);
  });

  it('formats the last-sync label', () => {
    const now = Date.now();
    expect(syncedAgo(0, now)).toBe('Never synced');
    expect(syncedAgo(now - 10_000, now)).toBe('Synced just now');
    expect(syncedAgo(now - 5 * 60_000, now)).toBe('Synced 5 min ago');
    expect(syncedAgo(now - 3 * 3_600_000, now)).toBe('Synced 3 h ago');
  });
});

describe('syncHealthConnect', () => {
  beforeEach(() => {
    resetHealthConnect();
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  const today = new Date(2026, 11, 10, 15, 0);
  const at = (h: number, m = 0) => new Date(2026, 11, 10, h, m).toISOString();

  it('imports daily totals and sessions, and is idempotent', async () => {
    const { repositories: repos } = createTestDatabase();
    hc.granted = hc.allow.map((recordType) => ({ accessType: 'read' as const, recordType }));
    hc.days = [{ date: '2026-12-10', steps: 8432, distanceKm: 6.1, activeKcal: 410 }];
    hc.sessions = [
      { id: 's1', exerciseType: 56, startTime: at(7), endTime: at(7, 40), distanceKm: 6, avgHeartRate: 150, kcal: 380 },
    ];

    const first = await syncHealthConnect(repos, { now: today.getTime(), bodyweightKg: 70 });
    expect(first).toMatchObject({ created: 1, updated: 0, removed: 0, days: 30 });
    expect(repos.activity.day('2026-12-10')).toMatchObject({ steps: 8432, distanceKm: 6.1, activeKcal: 410 });
    const [w] = repos.workouts.byDate('2026-12-10');
    expect(w).toMatchObject({ source: 'health_connect', estCalories: 380, type: 'cardio' });
    expect(repos.settings.get('healthLastSyncAt')).toBe(today.getTime());

    const again = await syncHealthConnect(repos, { now: today.getTime() + 60_000, bodyweightKg: 70 });
    expect(again).toMatchObject({ created: 0, updated: 1, days: 2 });
    expect(repos.workouts.byDate('2026-12-10')).toHaveLength(1);

    hc.sessions = [];
    const pruned = await syncHealthConnect(repos, { now: today.getTime() + 120_000, bodyweightKg: 70 });
    expect(pruned.removed).toBe(1);
    expect(repos.workouts.byDate('2026-12-10')).toHaveLength(0);
  });

  it('only reads what was granted', async () => {
    const { repositories: repos } = createTestDatabase();
    hc.granted = [{ accessType: 'read', recordType: 'Steps' }];
    hc.days = [{ date: '2026-12-10', steps: 1200, distanceKm: 1 }];
    hc.sessions = [{ id: 's1', exerciseType: 56, startTime: at(7), endTime: at(7, 40) }];
    const r = await syncHealthConnect(repos, { now: today.getTime(), bodyweightKg: 70 });
    expect(r.created).toBe(0);
    expect(repos.activity.day('2026-12-10')).toMatchObject({ steps: 1200, distanceKm: null });
  });

  it('reports missing permissions and read failures as HealthError', async () => {
    const { repositories: repos } = createTestDatabase();
    await expect(syncHealthConnect(repos, { now: today.getTime(), bodyweightKg: 70 })).rejects.toMatchObject({
      kind: 'no_permission',
    });
    hc.granted = [{ accessType: 'read', recordType: 'Steps' }];
    hc.failReads = true;
    const err = await syncHealthConnect(repos, { now: today.getTime(), bodyweightKg: 70 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HealthError);
    expect(err).toMatchObject({ kind: 'failed' });
    expect(repos.settings.get('healthLastSyncAt')).toBe(0);
  });
});

describe('reminder scheduling', () => {
  beforeEach(() => resetNotifications());

  it('formats times', () => {
    expect(formatReminderTime('07:00')).toBe('7 AM');
    expect(formatReminderTime('13:30')).toBe('1:30 PM');
    expect(formatReminderTime('00:00')).toBe('12 AM');
  });

  it('schedules one daily notification per enabled time', async () => {
    const n = await syncReminders(
      settings({ meals: { enabled: true, times: ['13:00', '21:00'] }, workout: { enabled: true, times: ['18:00'] } }),
    );
    expect(n).toBe(3);
    expect(notif.scheduled).toHaveLength(3);
    expect(notif.scheduled.map((s) => s.trigger)).toContainEqual(
      expect.objectContaining({ type: 'daily', hour: 18, minute: 0, channelId: 'reminders' }),
    );
    expect(notif.scheduled.find((s) => s.content.data?.reminder === 'workout')?.content.title).toBe('Time to move');
  });

  it('only changes slots that differ and never touches foreign notifications', async () => {
    notif.scheduled.push({ identifier: 'other-app', content: { title: 'x', data: {} }, trigger: null });
    await syncReminders(settings({ meals: { enabled: true, times: ['13:00', '21:00'] } }));
    notif.scheduleCalls = 0;
    notif.cancelCalls = 0;

    await syncReminders(settings({ meals: { enabled: true, times: ['13:00', '19:00'] } }));
    expect(notif.scheduleCalls).toBe(1);
    expect(notif.cancelCalls).toBe(1);
    expect(notif.scheduled.map((s) => s.content.data?.time ?? s.identifier).sort()).toEqual(['13:00', '19:00', 'other-app']);

    await syncReminders(settings());
    expect(notif.scheduled.map((s) => s.identifier)).toEqual(['other-app']);
  });

  it('asks for permission and reports denied vs blocked', async () => {
    notif.granted = false;
    expect(await ensureNotificationPermission()).toBe('granted');
    expect(notif.prompts).toBe(1);
    expect(await ensureNotificationPermission()).toBe('granted');
    expect(notif.prompts).toBe(1);

    resetNotifications();
    notif.granted = false;
    notif.answer = false;
    expect(await ensureNotificationPermission()).toBe('denied');
    notif.canAskAgain = false;
    expect(await ensureNotificationPermission()).toBe('blocked');
    expect(notif.prompts).toBe(1);
  });
});
