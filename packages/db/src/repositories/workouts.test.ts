import { estimateCardioCalories, estimateStrengthCalories } from '@thrumwell/nutrition-core';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { appSettings, exercises, workoutSets } from '../schema.js';
import { SEED_CARDIO, SEED_STRENGTH } from '../seed/exercises.js';
import { seedExerciseDatabase, seedExerciseId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import { DuplicateExerciseError } from './exercises.js';
import { createRepositories } from './index.js';
import { weekStartOf, WorkoutValidationError } from './workouts.js';

const at = (day: number, hour = 7) => new Date(2026, 11, day, hour).getTime();
const BENCH = seedExerciseId('bench_press');
const SQUAT = seedExerciseId('back_squat');
const RUN = seedExerciseId('running');

function setup() {
  const { db } = openMigratedDb();
  seedExerciseDatabase(db);
  return { db, ...createRepositories(db) };
}

const strength = (day: number, benchSets: [number, number | null][], extra: Partial<Parameters<ReturnType<typeof setup>['workouts']['createStrength']>[0]> = {}) => ({
  startedAt: at(day),
  bodyweightKg: 70,
  exercises: [{ exerciseId: BENCH, sets: benchSets.map(([reps, weightKg]) => ({ reps, weightKg })) }],
  ...extra,
});

describe('exercise seed', () => {
  it('installs strength and cardio exercises, versioned and idempotent', () => {
    const { db } = openMigratedDb();
    expect(seedExerciseDatabase(db).updated).toBe(true);
    expect(seedExerciseDatabase(db).updated).toBe(false);
    const rows = db.select().from(exercises).all();
    expect(rows).toHaveLength(SEED_STRENGTH.length + SEED_CARDIO.length);
    expect(rows.find((r) => r.id === RUN)).toMatchObject({ kind: 'cardio', category: 'cardio', metKey: 'running' });
    expect(new Set(rows.map((r) => r.name.toLowerCase())).size).toBe(rows.length);
  });

  it('skips a seed name already used by a custom exercise and archives dropped seeds', () => {
    const { db } = openMigratedDb();
    const repos = createRepositories(db);
    const custom = repos.exercises.createCustom({ name: 'hip thrust', category: 'glutes' });
    db.insert(exercises).values({ id: seedExerciseId('gone'), name: 'Gone', category: 'core', kind: 'strength' }).run();
    seedExerciseDatabase(db);
    expect(repos.exercises.get(custom.id)).toMatchObject({ name: 'hip thrust', isCustom: true, archived: false });
    expect(repos.exercises.get(seedExerciseId('hip_thrust'))).toBeNull();
    expect(repos.exercises.get(seedExerciseId('gone'))!.archived).toBe(true);
    // A re-sync (newer app version) keeps working.
    db.delete(appSettings).run();
    expect(seedExerciseDatabase(db).updated).toBe(true);
  });
});

describe('exercise repository', () => {
  it('searches by tokens with prefix matches first, filtered by kind', () => {
    const { exercises: ex } = setup();
    const names = ex.search('bench').map((e) => e.name);
    expect(names.slice(0, 3).every((n) => n.startsWith('Bench'))).toBe(true);
    expect(names).toContain('Close-grip bench press');
    expect(ex.search('press dumbbell').map((e) => e.id)).toContain(seedExerciseId('db_bench_press'));
    expect(ex.search('run', { kind: 'cardio' }).map((e) => e.id)).toEqual([RUN]);
    expect(ex.search('legs').length).toBeGreaterThan(5);
  });

  it('creates custom exercises, rejects duplicates, revives archived ones', () => {
    const { exercises: ex } = setup();
    const c = ex.createCustom({ name: '  Zercher   squat ', category: 'legs' });
    expect(c).toMatchObject({ name: 'Zercher squat', kind: 'strength', metKey: null, isCustom: true });
    expect(() => ex.createCustom({ name: 'zercher SQUAT', category: 'legs' })).toThrow(DuplicateExerciseError);
    expect(() => ex.createCustom({ name: '', category: 'legs' })).toThrow(RangeError);
    ex.archive(c.id);
    expect(ex.search('zercher')).toEqual([]);
    expect(ex.createCustom({ name: 'Zercher squat', category: 'legs' }).id).toBe(c.id);
    expect(ex.createCustom({ name: 'Kabaddi', category: 'cardio', metKey: 'sports' })).toMatchObject({ kind: 'cardio', metKey: 'sports' });
  });

  it('lists recently used exercises', () => {
    const { exercises: ex, workouts } = setup();
    workouts.createStrength(strength(1, [[5, 60]]));
    workouts.createCardio({ startedAt: at(2), exerciseId: RUN, intensity: 'moderate', durationMin: 30, bodyweightKg: 70 });
    expect(ex.recent().map((e) => e.id)).toEqual([RUN, BENCH]);
    expect(ex.recent(8, { kind: 'strength' }).map((e) => e.id)).toEqual([BENCH]);
  });
});

describe('workout repository', () => {
  it('saves a strength workout with a MET estimate and returns it grouped by exercise', () => {
    const { workouts, activity } = setup();
    const id = workouts.createStrength({
      startedAt: at(3),
      durationMin: 50,
      notes: '  push day ',
      bodyweightKg: 70,
      exercises: [
        { exerciseId: BENCH, sets: [{ reps: 8, weightKg: 60, restSec: 90 }, { reps: 8, weightKg: 27.215542 }, { reps: null, weightKg: 60 }] },
        { exerciseId: SQUAT, sets: [{ reps: 5, weightKg: 100 }] },
        { exerciseId: seedExerciseId('push_up'), sets: [{ reps: 0, weightKg: null }] },
      ],
    });
    const w = workouts.get(id)!;
    expect(w).toMatchObject({ type: 'strength', localDate: '2026-12-03', durationMin: 50, notes: 'push day' });
    expect(w.blocks.map((b) => [b.exercise.id, b.sets.map((s) => [s.setIndex, s.reps, s.weightKg])])).toEqual([
      [BENCH, [[0, 8, 60], [1, 8, 27.216]]],
      [SQUAT, [[2, 5, 100]]],
    ]);
    const expected = estimateStrengthCalories(
      [{ sets: [{ reps: 8, weightKg: 60 }, { reps: 8, weightKg: 27.216 }] }, { sets: [{ reps: 5, weightKg: 100 }] }],
      70,
      50,
    ).kcal;
    expect(w.estCalories).toBe(expected);
    expect(activity.day('2026-12-03')).toMatchObject({ workouts: 1, workoutMinutes: 50, burnedKcal: expected });
  });

  it('validates input', () => {
    const { workouts } = setup();
    expect(() => workouts.createStrength(strength(1, [[0, 50]]))).toThrow(WorkoutValidationError);
    expect(() => workouts.createStrength(strength(1, [[5, 2000]]))).toThrow(/weightKg/);
    expect(() => workouts.createStrength({ ...strength(1, [[5, 50]]), exercises: [{ exerciseId: RUN, sets: [{ reps: 5, weightKg: 1 }] }] })).toThrow(/not a strength/);
    expect(() => workouts.createCardio({ startedAt: at(1), exerciseId: BENCH, intensity: 'light', durationMin: 10, bodyweightKg: 70 })).toThrow(/not a cardio/);
    expect(() => workouts.createCardio({ startedAt: at(1), exerciseId: RUN, intensity: 'light', durationMin: 0, bodyweightKg: 70 })).toThrow(/durationMin/);
    expect(() => workouts.createCardio({ startedAt: at(1), exerciseId: RUN, intensity: 'light', durationMin: 10, avgHeartRate: 400, bodyweightKg: 70 })).toThrow(/heartRate/);
  });

  it('keeps a tracked (GPS-measured) session as recorded: it can be deleted, not edited', () => {
    const { workouts } = setup();
    const input = { startedAt: at(4), exerciseId: RUN, intensity: 'moderate' as const, durationMin: 12, distanceKm: 2.1, bodyweightKg: 70 };
    const id = workouts.createCardio(input, 'tracked');
    expect(workouts.get(id)).toMatchObject({ source: 'tracked', durationMin: 12 });
    expect(() => workouts.updateCardio(id, { ...input, durationMin: 60 })).toThrow(/tracked workout can’t be edited/);
    expect(workouts.get(id)!.durationMin).toBe(12);
    workouts.delete(id);
    expect(workouts.get(id)).toBeNull();
    // Logged by hand: still editable.
    const manual = workouts.createCardio(input);
    workouts.updateCardio(manual, { ...input, durationMin: 20 });
    expect(workouts.get(manual)).toMatchObject({ source: 'manual', durationMin: 20 });
  });

  it('saves cardio with distance, intensity and heart rate', () => {
    const { workouts } = setup();
    const id = workouts.createCardio({ startedAt: at(4), exerciseId: RUN, intensity: 'moderate', durationMin: 30, distanceKm: 5.004, avgHeartRate: 152, bodyweightKg: 70 });
    const w = workouts.get(id)!;
    expect(w).toMatchObject({ type: 'cardio', durationMin: 30, estCalories: estimateCardioCalories({ activity: 'running', intensity: 'moderate', minutes: 30, bodyweightKg: 70 }) });
    expect(w.blocks[0]!.sets[0]).toMatchObject({ durationSec: 1800, distanceKm: 5, intensity: 'moderate', avgHeartRate: 152 });
    expect(workouts.cardioHistory(RUN)).toEqual([
      { workoutId: id, localDate: '2026-12-04', durationMin: 30, distanceKm: 5, paceMinPerKm: 6, estCalories: w.estCalories },
    ]);
    expect(workouts.recent()[0]).toMatchObject({ id, exerciseNames: ['Running'], setCount: 1, distanceKm: 5 });
  });

  it('updates (replacing sets) and deletes with cascade', () => {
    const { db, workouts } = setup();
    const id = workouts.createStrength(strength(5, [[5, 60], [5, 60]]));
    workouts.updateStrength(id, strength(6, [[3, 80]], { durationMin: 20 }));
    const w = workouts.get(id)!;
    expect(w).toMatchObject({ localDate: '2026-12-06', durationMin: 20 });
    expect(w.blocks[0]!.sets.map((s) => [s.reps, s.weightKg])).toEqual([[3, 80]]);
    expect(() => workouts.updateStrength('nope', strength(6, [[3, 80]]))).toThrow(/not found/);
    workouts.delete(id);
    expect(workouts.get(id)).toBeNull();
    expect(db.select().from(workoutSets).where(eq(workoutSets.workoutId, id)).all()).toEqual([]);
  });

  it('lists by date, calendar days and weekly totals', () => {
    const { workouts } = setup();
    workouts.createStrength(strength(1, [[5, 60]], { durationMin: 40 })); // Tue (week of Mon 30 Nov)
    workouts.createStrength(strength(8, [[5, 60]], { durationMin: 45 })); // Tue (week of 7 Dec)
    workouts.createCardio({ startedAt: at(8, 18), exerciseId: RUN, intensity: 'light', durationMin: 20, bodyweightKg: 70 });
    workouts.createStrength(strength(9, [[5, 60]])); // no duration
    expect(workouts.byDate('2026-12-08').map((w) => w.type)).toEqual(['cardio', 'strength']);
    expect(workouts.daysWithWorkouts('2026-12-01', '2026-12-31')).toEqual([
      { localDate: '2026-12-01', count: 1 },
      { localDate: '2026-12-08', count: 2 },
      { localDate: '2026-12-09', count: 1 },
    ]);
    expect(weekStartOf('2026-12-13')).toBe('2026-12-07'); // Sunday → Monday before
    expect(weekStartOf('2026-12-13', 0)).toBe('2026-12-13'); // Sunday-first weeks
    expect(weekStartOf('2026-12-12', 0)).toBe('2026-12-06');
    expect(workouts.weeklyTotals(2, '2026-12-10', 0).map((w) => [w.weekStart, w.workouts])).toEqual([
      ['2026-11-29', 1],
      ['2026-12-06', 3],
    ]);
    const weeks = workouts.weeklyTotals(3, '2026-12-10');
    expect(weeks.map((w) => [w.weekStart, w.minutes, w.workouts])).toEqual([
      ['2026-11-23', 0, 0],
      ['2026-11-30', 40, 1],
      ['2026-12-07', 65, 3],
    ]);
  });

  it('tracks progression, records and records set in a workout', () => {
    const { workouts } = setup();
    const a = workouts.createStrength(strength(1, [[5, 60], [5, 60]]));
    const b = workouts.createStrength(strength(3, [[5, 65], [8, 50]]));
    const c = workouts.createStrength(strength(5, [[5, 62]]));
    expect(workouts.progression(BENCH).map((s) => [s.workoutId, s.topWeightKg, s.volumeKg])).toEqual([
      [a, 60, 600],
      [b, 65, 725],
      [c, 62, 310],
    ]);
    expect(workouts.personalRecords(BENCH).map((r) => [r.kind, r.value, r.workoutId])).toEqual([
      ['heaviest', 65, b],
      ['one_rep_max', 75.8, b],
      ['volume', 725, b],
    ]);
    expect(Object.keys(workouts.recordsIn(a))).toEqual([]);
    expect(workouts.recordsIn(b)[BENCH]!.map((r) => r.kind)).toEqual(['heaviest', 'one_rep_max', 'volume']);
    expect(workouts.recordsIn(c)).toEqual({});
    expect(workouts.recordsBetween('2026-12-01', '2026-12-31').map((r) => [r.workoutId, r.exerciseName, r.records.length])).toEqual([
      [b, 'Bench press (barbell)', 3],
    ]);
    expect(workouts.recordsBetween('2026-12-04', '2026-12-31')).toEqual([]);
    expect(workouts.lastSets(BENCH)).toEqual([{ reps: 5, weightKg: 62 }]);
    expect(workouts.lastSets(BENCH, c)).toEqual([{ reps: 5, weightKg: 65 }, { reps: 8, weightKg: 50 }]);
  });

  it('keeps history when an exercise is archived', () => {
    const { workouts, exercises: ex } = setup();
    const custom = ex.createCustom({ name: 'Landmine press', category: 'shoulders' });
    const id = workouts.createStrength({ startedAt: at(2), bodyweightKg: 70, exercises: [{ exerciseId: custom.id, sets: [{ reps: 10, weightKg: 20 }] }] });
    ex.archive(custom.id);
    expect(workouts.get(id)!.blocks[0]!.exercise).toMatchObject({ name: 'Landmine press', archived: true });
  });
});
