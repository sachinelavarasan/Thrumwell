import { describe, expect, it } from 'vitest';
import { createBackup, restoreBackup, wipeUserData } from '../backup.js';
import { appSettings, workoutRoutines } from '../schema.js';
import { STARTER_ROUTINES } from '../seed/routines.js';
import { seedDatabase, seedExerciseId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import { createRepositories } from './index.js';

function setup() {
  const { db } = openMigratedDb();
  seedDatabase(db);
  return { db, ...createRepositories(db) };
}
const bench = { exerciseId: seedExerciseId('bench_press'), sets: 3, repsMin: 8, repsMax: 12, restSec: 90 };
const squat = { ...bench, exerciseId: seedExerciseId('back_squat') };

describe('routines', () => {
  it('saves, reorders and deletes', () => {
    const { routines } = setup();
    const id = routines.save({ name: '  Day A ', items: [bench, squat] });
    expect(routines.get(id)).toMatchObject({ name: 'Day A', lastUsedAt: null, items: [{ ...bench, exercise: { name: 'Bench press (barbell)', category: 'chest' } }, squat] });
    routines.save({ name: 'Day A', items: [squat, bench] }, id);
    expect(routines.get(id)!.items.map((i) => i.exerciseId)).toEqual([squat.exerciseId, bench.exerciseId]);
    routines.delete(id);
    expect(routines.list()).toEqual([]);
  });

  it('lists the last used first', () => {
    const { routines } = setup();
    const a = routines.save({ name: 'A', items: [bench] });
    routines.save({ name: 'B', items: [bench] });
    routines.markUsed(a);
    expect(routines.list().map((r) => r.name)).toEqual(['A', 'B']);
  });

  it('rejects an invalid plan', () => {
    const { routines } = setup();
    for (const bad of [{ sets: 0 }, { repsMin: 13 }, { repsMax: 51 }, { restSec: 601 }, { sets: 2.5 }, { exerciseId: 'nope' }]) {
      expect(() => routines.save({ name: 'X', items: [{ ...bench, ...bad }] })).toThrow();
    }
    expect(() => routines.save({ name: ' ', items: [bench] })).toThrow(/name/);
    expect(() => routines.save({ name: 'X', items: [] })).toThrow(/exercise/);
  });

  it('leaves out an exercise that no longer exists', () => {
    const { db, routines } = setup();
    db.insert(workoutRoutines).values({ id: 'r', name: 'Old', items: [{ ...bench, exerciseId: 'gone' }, squat] }).run();
    expect(routines.get('r')!.items.map((i) => i.exerciseId)).toEqual([squat.exerciseId]);
  });

  it('every starter is a valid routine', () => {
    const { routines } = setup();
    for (const s of STARTER_ROUTINES) expect(routines.get(routines.save(s))!.items).toHaveLength(s.items.length);
  });

  it('does not touch past workouts when changed or deleted', () => {
    const { routines, workouts } = setup();
    const id = routines.save({ name: 'A', items: [bench] });
    const w = workouts.createStrength({ startedAt: Date.now(), title: 'A', bodyweightKg: 70, exercises: [{ exerciseId: bench.exerciseId, sets: [{ reps: 8, weightKg: 60 }] }] });
    const before = workouts.get(w);
    routines.save({ name: 'Changed', items: [squat] }, id);
    routines.delete(id);
    expect(workouts.get(w)).toEqual(before);
  });

  it('backs up routines but not the workout in progress, and erases both', () => {
    const { db, routines } = setup();
    routines.save({ name: 'A', items: [bench] });
    routines.saveLive({ v: 1 });
    expect(routines.live()).toEqual({ v: 1 });
    const backup = JSON.parse(JSON.stringify(createBackup(db, { schemaVersion: 9 })));
    expect(JSON.stringify(backup)).not.toContain('__live_workout');
    wipeUserData(db);
    expect(routines.list()).toEqual([]);
    expect(routines.live()).toBeNull();
    restoreBackup(db, backup, 'merge');
    expect(routines.list()).toMatchObject([{ name: 'A', items: [bench] }]);
    db.insert(appSettings).values({ key: '__live_workout', value: '{broken' }).run();
    expect(routines.live()).toBeNull();
  });
});
