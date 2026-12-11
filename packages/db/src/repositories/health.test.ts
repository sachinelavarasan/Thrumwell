import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { appSettings, workouts } from '../schema.js';
import { seedDatabase, seedExerciseId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import type { ImportedSession } from './health.js';
import { looksLikeSameWorkout } from './health.js';
import { createRepositories } from './index.js';
import { DEFAULT_REMINDER_TIMES } from './reminders.js';

const at = (day: number, hour: number, min = 0) => new Date(2026, 11, day, hour, min).getTime();
const MIN = 60_000;

function setup() {
  const { db } = openMigratedDb();
  seedDatabase(db);
  return { db, ...createRepositories(db) };
}

const run = (over: Partial<ImportedSession> = {}): ImportedSession => ({
  externalId: 'hc-1',
  startedAt: at(5, 7),
  endedAt: at(5, 7, 32),
  type: 'cardio',
  exerciseId: seedExerciseId('running'),
  title: 'Morning run',
  distanceKm: 5.123,
  avgHeartRate: 151.4,
  kcal: 320.6,
  ...over,
});

describe('reminders', () => {
  it('defaults to off with sensible times, and saves changes', () => {
    const { reminders } = setup();
    const all = reminders.getAll();
    expect(Object.keys(all)).toEqual(['meals', 'weigh_in', 'water', 'workout']);
    expect(all.workout).toEqual({ enabled: false, times: [...DEFAULT_REMINDER_TIMES.workout] });
    expect(reminders.set('water', { enabled: true, times: ['21:00', '08:30', '08:30', '25:00', 'nope'] })).toEqual({
      enabled: true,
      times: ['08:30', '21:00'],
    });
    expect(reminders.getAll().water).toEqual({ enabled: true, times: ['08:30', '21:00'] });
    // Empty times keep the previous ones; enabled can be toggled alone.
    expect(reminders.set('water', { times: [] }).times).toEqual(['08:30', '21:00']);
    expect(reminders.set('water', { enabled: false })).toEqual({ enabled: false, times: ['08:30', '21:00'] });
  });
});

describe('health settings', () => {
  it('stores the toggle and last sync time', () => {
    const { settings, db } = setup();
    expect(settings.get('healthConnectEnabled')).toBe(false);
    settings.set('healthConnectEnabled', true);
    settings.set('healthLastSyncAt', 123);
    expect(settings.getAll()).toMatchObject({ healthConnectEnabled: true, healthLastSyncAt: 123 });
    expect(() => settings.set('healthLastSyncAt', -1)).toThrow();
    db.update(appSettings).set({ value: '"yes"' }).where(eq(appSettings.key, 'healthConnectEnabled')).run();
    expect(settings.get('healthConnectEnabled')).toBe(false);
  });
});

describe('health import', () => {
  it('creates a tagged workout, then updates it on re-sync instead of duplicating', () => {
    const { health, workouts: repo, activity } = setup();
    expect(health.importSession(run())).toBe('created');
    const [w] = repo.recent(5);
    expect(w).toMatchObject({ source: 'health_connect', type: 'cardio', durationMin: 32, estCalories: 321, title: 'Morning run', distanceKm: 5.12 });
    expect(repo.get(w!.id)!.blocks[0]!.sets[0]).toMatchObject({ avgHeartRate: 151, durationSec: 1920 });

    expect(health.importSession(run({ kcal: 300, endedAt: at(5, 7, 40) }))).toBe('updated');
    expect(repo.recent(5)).toHaveLength(1);
    expect(repo.recent(5)[0]).toMatchObject({ durationMin: 40, estCalories: 300 });
    expect(activity.day('2026-12-05')).toMatchObject({ workouts: 1, burnedKcal: 300 });
  });

  it('imports strength sessions without sets', () => {
    const { health, workouts: repo } = setup();
    health.importSession(run({ externalId: 's1', type: 'strength', exerciseId: null, title: 'Strength training', distanceKm: null }));
    const w = repo.recent(1)[0]!;
    expect(w).toMatchObject({ type: 'strength', setCount: 0, title: 'Strength training' });
  });

  it('links to a matching tracked session instead of duplicating it', () => {
    const { health, workouts: repo } = setup();
    const tracked = repo.createCardio(
      { startedAt: at(5, 7), exerciseId: seedExerciseId('running'), intensity: 'moderate', durationMin: 30, bodyweightKg: 70 },
      'tracked',
    );
    expect(health.importSession(run())).toBe('duplicate');
    expect(repo.recent(5).map((w) => w.id)).toEqual([tracked]);
  });

  it('links to a matching manual workout instead of duplicating it', () => {
    const { health, workouts: repo, activity } = setup();
    const manual = repo.createCardio({
      startedAt: at(5, 9), // logged after the run
      exerciseId: seedExerciseId('running'),
      intensity: 'moderate',
      durationMin: 30,
      bodyweightKg: 70,
    });
    expect(health.importSession(run())).toBe('duplicate');
    expect(repo.recent(5).map((w) => w.id)).toEqual([manual]);
    expect(activity.day('2026-12-05').workouts).toBe(1);
    // Re-sync keeps it linked; a second run the same day is imported.
    expect(health.importSession(run())).toBe('duplicate');
    expect(health.importSession(run({ externalId: 'hc-2', startedAt: at(5, 18), endedAt: at(5, 18, 20) }))).toBe('created');
  });

  it('does not bring back a session the user deleted', () => {
    const { health, workouts: repo } = setup();
    health.importSession(run());
    repo.delete(repo.recent(1)[0]!.id);
    expect(health.importSession(run())).toBe('dismissed');
    expect(repo.recent(5)).toEqual([]);
  });

  it('prunes sessions deleted upstream within the synced window only', () => {
    const { health, workouts: repo, db } = setup();
    health.importSession(run({ externalId: 'a', startedAt: at(5, 7), endedAt: at(5, 8) }));
    health.importSession(run({ externalId: 'b', startedAt: at(1, 7), endedAt: at(1, 8) }));
    const removed = health.pruneSessions(at(3, 0), at(10, 0), new Set(['zzz']));
    expect(removed).toBe(1);
    expect(repo.recent(5).map((w) => w.localDate)).toEqual(['2026-12-01']);
    expect(db.select().from(workouts).where(eq(workouts.source, 'health_connect')).all()).toHaveLength(1);
  });

  it('stores daily values, clears zeros, keeps manual steps separate', () => {
    const { health, activity, db } = setup();
    health.setDaily('2026-12-05', { steps: 8123.4, distanceKm: 6.237, activeKcal: 412.2 });
    expect(activity.day('2026-12-05')).toMatchObject({ steps: 8123, distanceKm: 6.24, activeKcal: 412, burnedKcal: 0 });
    health.setDaily('2026-12-05', { steps: 9000 }); // others untouched
    expect(activity.day('2026-12-05')).toMatchObject({ steps: 9000, distanceKm: 6.24 });
    health.setDaily('2026-12-05', { distanceKm: 0 });
    expect(activity.day('2026-12-05').distanceKm).toBeNull();
    expect(health.summary()).toEqual({ workouts: 0, days: 1 });
    health.removeAll();
    expect(activity.day('2026-12-05')).toMatchObject({ steps: null, activeKcal: null });
    expect(db.select().from(workouts).all()).toEqual([]);
  });

  it('validates sessions', () => {
    const { health } = setup();
    expect(() => health.importSession(run({ exerciseId: null }))).toThrow(/exercise/);
    expect(() => health.importSession(run({ endedAt: at(5, 6) }))).toThrow(/end/);
  });
});

describe('looksLikeSameWorkout', () => {
  const s = run();
  const manual = { id: 'm', localDate: '2026-12-05', startedAt: at(5, 20), durationMin: 60, type: 'cardio', exerciseIds: [seedExerciseId('running')] };
  it('needs the same day and kind', () => {
    expect(looksLikeSameWorkout({ ...manual, localDate: '2026-12-06' }, s)).toBe(false);
    expect(looksLikeSameWorkout({ ...manual, exerciseIds: [seedExerciseId('cycling')] }, s)).toBe(false);
    expect(looksLikeSameWorkout({ ...manual, type: 'strength' }, s)).toBe(false);
  });
  it('matches on time or on similar length', () => {
    expect(looksLikeSameWorkout(manual, s)).toBe(false); // 12 h later, 60 vs 32 min
    expect(looksLikeSameWorkout({ ...manual, durationMin: 30 }, s)).toBe(true);
    expect(looksLikeSameWorkout({ ...manual, startedAt: at(5, 8) }, s)).toBe(true);
    expect(looksLikeSameWorkout({ ...manual, startedAt: s.startedAt + 200 * MIN, durationMin: null }, s)).toBe(true);
  });
});
