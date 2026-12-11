import { describe, expect, it } from 'vitest';
import { bodyweightEntries, goals } from '../schema.js';
import { openMigratedDb } from '../test/memory-db.js';
import { createProfileRepository, PROFILE_ID, type GoalInput, type ProfileInput } from './profile.js';

const profile: ProfileInput = {
  name: 'Asha',
  sex: 'female',
  birthYear: 1994,
  heightCm: 162,
  activityLevel: 'light',
};

const goal: GoalInput = {
  goalType: 'cut',
  startWeightKg: 68,
  targetWeightKg: 62,
  calorieTarget: 1650,
  proteinTargetG: 150,
  carbsTargetG: 140,
  fatTargetG: 54,
  fiberTargetG: 23,
  targetsSource: 'suggested',
  bmrKcal: 1380,
  tdeeKcal: 1898,
};

describe('profile repository', () => {
  it('is empty before onboarding', () => {
    const repo = createProfileRepository(openMigratedDb().db);
    expect(repo.get()).toBeNull();
    expect(repo.getGoal()).toBeNull();
    expect(repo.isOnboarded()).toBe(false);
    expect(repo.currentWeightKg()).toBeNull();
  });

  it('completes onboarding atomically: profile, goal and first weigh-in', () => {
    const { db } = openMigratedDb();
    const repo = createProfileRepository(db);
    repo.completeOnboarding({ profile, goal, weightKg: 68, now: new Date(2026, 11, 11, 8) });

    expect(repo.isOnboarded()).toBe(true);
    expect(repo.get()).toMatchObject({ id: PROFILE_ID, ...profile });
    expect(repo.getGoal()).toMatchObject({ profileId: PROFILE_ID, ...goal });
    const weights = db.select().from(bodyweightEntries).all();
    expect(weights).toHaveLength(1);
    expect(weights[0]).toMatchObject({ weightKg: 68, localDate: '2026-12-11', source: 'manual' });
    expect(repo.currentWeightKg()).toBe(68);
  });

  it('rolls back onboarding entirely if any write fails', () => {
    const { db } = openMigratedDb();
    const repo = createProfileRepository(db);
    // NOT NULL violation on the goal → profile and weigh-in must not persist.
    const bad = { ...goal, calorieTarget: null as unknown as number };
    expect(() => repo.completeOnboarding({ profile, goal: bad, weightKg: 68 })).toThrow();
    expect(repo.get()).toBeNull();
    expect(db.select().from(bodyweightEntries).all()).toEqual([]);
  });

  it('updates profile and goal in place (single row each), keeping startedAt', () => {
    const { db } = openMigratedDb();
    const repo = createProfileRepository(db);
    repo.completeOnboarding({ profile, goal, weightKg: 68 });
    const first = repo.getGoal()!;

    repo.save({ ...profile, activityLevel: 'active' });
    repo.saveGoal({ ...goal, calorieTarget: 1800, targetsSource: 'custom' });

    expect(repo.get()!.activityLevel).toBe('active');
    const updated = repo.getGoal()!;
    expect(db.select().from(goals).all()).toHaveLength(1);
    expect(updated).toMatchObject({ id: first.id, calorieTarget: 1800, targetsSource: 'custom', startedAt: first.startedAt });
  });

  it('refuses a goal without a profile', () => {
    const repo = createProfileRepository(openMigratedDb().db);
    expect(() => repo.saveGoal(goal)).toThrow(/FOREIGN KEY/);
  });

  it('falls back to the goal start weight when there are no weigh-ins', () => {
    const { db } = openMigratedDb();
    const repo = createProfileRepository(db);
    repo.completeOnboarding({ profile, goal, weightKg: 68 });
    db.delete(bodyweightEntries).run();
    expect(repo.currentWeightKg()).toBe(68);
  });
});

describe('saveProfileAndRetarget', () => {
  it('recomputes suggested targets from the new profile and latest weight', async () => {
    const { suggestPlan } = await import('@thrumwell/nutrition-core');
    const { db } = openMigratedDb();
    const repo = createProfileRepository(db);
    repo.completeOnboarding({ profile, goal, weightKg: 68 });

    const next = { ...profile, activityLevel: 'active' as const };
    expect(repo.saveProfileAndRetarget(next, { defaultWeightKg: 70 })).toEqual({ retargeted: true });

    const plan = suggestPlan({ ...next, weightKg: 68, goalType: 'cut' });
    expect(repo.getGoal()).toMatchObject({ ...plan, targetsSource: 'suggested' });
  });

  it('applies a goal-type change and recomputes when suggested', async () => {
    const { suggestPlan } = await import('@thrumwell/nutrition-core');
    const repo = createProfileRepository(openMigratedDb().db);
    repo.completeOnboarding({ profile, goal, weightKg: 68 });
    repo.saveProfileAndRetarget(profile, { defaultWeightKg: 70, goalType: 'maintain', targetWeightKg: null });
    expect(repo.getGoal()).toMatchObject({
      goalType: 'maintain',
      targetWeightKg: null,
      calorieTarget: suggestPlan({ ...profile, weightKg: 68, goalType: 'maintain' }).calorieTarget,
    });
  });

  it('never overwrites custom targets', () => {
    const repo = createProfileRepository(openMigratedDb().db);
    repo.completeOnboarding({ profile, goal: { ...goal, targetsSource: 'custom', calorieTarget: 1900 }, weightKg: 68 });
    const r = repo.saveProfileAndRetarget({ ...profile, activityLevel: 'very_active' }, { defaultWeightKg: 70, goalType: 'bulk' });
    expect(r).toEqual({ retargeted: false });
    expect(repo.getGoal()).toMatchObject({ calorieTarget: 1900, targetsSource: 'custom', goalType: 'bulk' });
    expect(repo.get()!.activityLevel).toBe('very_active');
  });
});
