import { suggestPlan } from '@thrumwell/nutrition-core';
import { describe, expect, it } from 'vitest';
import { activityLogs, workouts } from '../schema.js';
import { seedDatabase, seedExerciseId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import { createRepositories } from './index.js';
import type { ProfileInput } from './profile.js';

const profile: ProfileInput = { name: 'Asha', sex: 'female', birthYear: 1994, heightCm: 162, activityLevel: 'light' };
const T0 = new Date(2026, 11, 1, 8).getTime();
const DAY = 86_400_000;

function setup(targetsSource: 'suggested' | 'custom' = 'suggested') {
  const { db } = openMigratedDb();
  const repos = createRepositories(db);
  const plan = suggestPlan({ ...profile, weightKg: 70, goalType: 'cut' });
  repos.profile.completeOnboarding({
    profile,
    goal: { goalType: 'cut', startWeightKg: 70, targetWeightKg: 62, ...plan, targetsSource },
    weightKg: 70,
    now: new Date(T0),
  });
  return { db, ...repos };
}

describe('body repository', () => {
  it('logs a weigh-in and re-suggests targets from the new weight', () => {
    const { body, profile: p } = setup();
    const before = p.getGoal()!.calorieTarget;
    const r = body.logWeight({ weightKg: 66.04, measuredAt: T0 + 7 * DAY });
    expect(r.retargeted).toBe(true);
    expect(body.latest()).toMatchObject({ weightKg: 66, localDate: '2026-12-08' });
    expect(p.currentWeightKg()).toBe(66);
    const expected = suggestPlan({ ...profile, weightKg: 66, goalType: 'cut' }).calorieTarget;
    expect(p.getGoal()!.calorieTarget).toBe(expected);
    expect(expected).toBeLessThan(before);
  });

  it('never touches custom targets', () => {
    const { body, profile: p } = setup('custom');
    const before = p.getGoal()!;
    expect(body.logWeight({ weightKg: 60, measuredAt: T0 + DAY }).retargeted).toBe(false);
    expect(p.getGoal()!.calorieTarget).toBe(before.calorieTarget);
  });

  it('back-filling an older weigh-in does not change targets', () => {
    const { body, profile: p } = setup();
    body.logWeight({ weightKg: 68, measuredAt: T0 + 5 * DAY });
    const target = p.getGoal()!.calorieTarget;
    expect(body.logWeight({ weightKg: 75, measuredAt: T0 + 2 * DAY }).retargeted).toBe(false);
    expect(p.getGoal()!.calorieTarget).toBe(target);
    expect(body.latest()!.weightKg).toBe(68);
  });

  it('deleting the newest weigh-in falls back to the previous one', () => {
    const { body, profile: p } = setup();
    const { id } = body.logWeight({ weightKg: 60, measuredAt: T0 + DAY });
    expect(body.delete(id).retargeted).toBe(true);
    expect(p.currentWeightKg()).toBe(70);
    expect(p.getGoal()!.calorieTarget).toBe(suggestPlan({ ...profile, weightKg: 70, goalType: 'cut' }).calorieTarget);
  });

  it('rejects impossible weights and lists history', () => {
    const { body } = setup();
    expect(() => body.logWeight({ weightKg: 5 })).toThrow(RangeError);
    expect(() => body.logWeight({ weightKg: Number.NaN })).toThrow(RangeError);
    body.logWeight({ weightKg: 69.5, measuredAt: T0 + 3 * DAY });
    expect(body.since(T0 + DAY).map((e) => e.weightKg)).toEqual([69.5]);
    expect(body.recent().map((e) => e.weightKg)).toEqual([69.5, 70]);
  });
});

describe('recent walks and runs', () => {
  it('follows the kind of the newest session and flags a longest one', () => {
    const { db } = openMigratedDb();
    seedDatabase(db);
    const { activity, workouts: repo } = createRepositories(db);
    expect(activity.recentMoves()).toBeNull();
    const move = (day: number, slug: string, distanceKm: number | null) =>
      repo.createCardio({
        startedAt: new Date(2026, 11, day, 7).getTime(),
        exerciseId: seedExerciseId(slug),
        intensity: 'moderate',
        durationMin: 30,
        distanceKm,
        bodyweightKg: 70,
      });
    move(1, 'running', 4);
    expect(activity.recentMoves()).toMatchObject({ kind: 'run', longestYet: false });
    move(2, 'walking', 9);
    expect(activity.recentMoves()).toMatchObject({ kind: 'walk', longestYet: false });
    const id = move(3, 'running', 5.2);
    move(4, 'cycling', 20);
    move(5, 'running', null);
    const r = activity.recentMoves()!;
    expect(r).toMatchObject({ kind: 'run', longestYet: true });
    expect(r.sessions.map((s) => s.distanceKm)).toEqual([5.2, 4]);
    expect(r.sessions[0]).toMatchObject({ workoutId: id, localDate: '2026-12-03', durationMin: 30, source: 'manual' });
    move(6, 'running', 5.2);
    expect(activity.recentMoves()).toMatchObject({ longestYet: false });
    expect(activity.recentMoves(1)!.sessions).toHaveLength(1);
    // Every kind counts toward distance; days outside the range don't.
    expect(activity.workoutDistanceKm('2026-12-03', '2026-12-05')).toBe(25.2);
    expect(activity.workoutDistanceKm('2026-12-20', '2026-12-21')).toBe(0);
  });
});

describe('activity repository', () => {
  it('is empty without data', () => {
    const { activity } = setup();
    expect(activity.day('2026-12-01')).toEqual({ localDate: '2026-12-01', workouts: 0, workoutMinutes: 0, burnedKcal: 0, steps: null, distanceKm: null, activeKcal: null });
  });

  it('sums workouts and takes the highest step count across sources', () => {
    const { db, activity } = setup();
    db.insert(workouts)
      .values([
        { id: 'w1', localDate: '2026-12-01', startedAt: T0, type: 'strength', durationMin: 45, estCalories: 210 },
        { id: 'w2', localDate: '2026-12-01', startedAt: T0 + 3600_000, type: 'cardio', durationMin: 30, estCalories: 260 },
        { id: 'w3', localDate: '2026-12-02', startedAt: T0 + DAY, type: 'cardio', durationMin: 20, estCalories: 150 },
      ])
      .run();
    db.insert(activityLogs)
      .values([
        { id: 'a1', localDate: '2026-12-01', kind: 'steps', value: 6400, source: 'manual' },
        { id: 'a2', localDate: '2026-12-01', kind: 'steps', value: 7120, source: 'health_connect' },
      ])
      .run();
    expect(activity.day('2026-12-01')).toEqual({ localDate: '2026-12-01', workouts: 2, workoutMinutes: 75, burnedKcal: 470, steps: 7120, distanceKm: null, activeKcal: null });
  });
});
