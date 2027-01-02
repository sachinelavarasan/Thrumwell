import { suggestPlan, type GoalType } from '@thrumwell/nutrition-core';
import { desc, eq } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { newId } from '../ids.js';
import { bodyweightEntries, goals, profiles } from '../schema.js';
import { recordTargets } from './targets.js';

/** Thrumwell is single-user per database: the one profile row always has this id. */
export const PROFILE_ID = 'local';

export type Profile = typeof profiles.$inferSelect;
export type Goal = typeof goals.$inferSelect;

export type ProfileInput = Pick<Profile, 'name' | 'sex' | 'birthYear' | 'heightCm' | 'activityLevel'>;

export type GoalInput = Pick<
  Goal,
  | 'goalType'
  | 'startWeightKg'
  | 'targetWeightKg'
  | 'calorieTarget'
  | 'proteinTargetG'
  | 'carbsTargetG'
  | 'fatTargetG'
  | 'fiberTargetG'
  | 'targetsSource'
  | 'bmrKcal'
  | 'tdeeKcal'
>;

export interface OnboardingInput {
  profile: ProfileInput;
  goal: GoalInput;
  /** Current weight — recorded as the first weigh-in. */
  weightKg: number;
  now?: Date;
}

function upsertProfile(db: Db, input: ProfileInput, now: number) {
  db.insert(profiles)
    .values({ id: PROFILE_ID, ...input, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: profiles.id, set: { ...input, updatedAt: now } })
    .run();
}

function upsertGoal(db: Db, input: GoalInput, now: number) {
  db.insert(goals)
    .values({ id: newId(), profileId: PROFILE_ID, ...input, startedAt: now, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: goals.profileId, set: { ...input, updatedAt: now } })
    .run();
  recordTargets(db, now);
}

/**
 * Recompute `suggested` targets for a new body weight (e.g. after a weigh-in).
 * Custom targets are left alone. Runs on the given db/transaction.
 */
export function retargetForWeight(db: Db, weightKg: number): boolean {
  const profile = db.select().from(profiles).where(eq(profiles.id, PROFILE_ID)).get();
  const goal = db.select().from(goals).where(eq(goals.profileId, PROFILE_ID)).get();
  if (!profile || !goal || goal.targetsSource !== 'suggested') return false;
  const plan = suggestPlan({ ...profile, weightKg, goalType: goal.goalType });
  upsertGoal(db, { ...goal, ...plan }, Date.now());
  return true;
}

export function createProfileRepository(db: Db) {
  const currentWeightKg = (): number | null => {
    const latest = db
      .select({ w: bodyweightEntries.weightKg })
      .from(bodyweightEntries)
      .orderBy(desc(bodyweightEntries.measuredAt))
      .limit(1)
      .get();
    if (latest) return latest.w;
    const g = db.select({ w: goals.startWeightKg }).from(goals).where(eq(goals.profileId, PROFILE_ID)).get();
    return g?.w ?? null;
  };

  return {
    get(): Profile | null {
      return db.select().from(profiles).where(eq(profiles.id, PROFILE_ID)).get() ?? null;
    },

    save(input: ProfileInput): Profile {
      upsertProfile(db, input, Date.now());
      return this.get()!;
    },

    getGoal(): Goal | null {
      return db.select().from(goals).where(eq(goals.profileId, PROFILE_ID)).get() ?? null;
    },

    /** Requires a profile (FK). Keeps `startedAt` from the first save. */
    saveGoal(input: GoalInput): Goal {
      db.transaction((tx) => upsertGoal(tx, input, Date.now()));
      return this.getGoal()!;
    },

    isOnboarded(): boolean {
      return this.get() !== null && this.getGoal() !== null;
    },

    /** Profile + goal + first weigh-in, atomically. */
    completeOnboarding({ profile, goal, weightKg, now = new Date() }: OnboardingInput): void {
      const ts = now.getTime();
      db.transaction((tx) => {
        upsertProfile(tx, profile, ts);
        upsertGoal(tx, goal, ts);
        tx.insert(bodyweightEntries)
          .values({ id: newId(), localDate: toLocalDate(now), measuredAt: ts, weightKg, source: 'manual' })
          .run();
      });
    },

    /**
     * Weight used for suggestions and calorie-burn estimates:
     * latest weigh-in → goal start weight → null (caller applies the setting default).
     */
    currentWeightKg,

    /**
     * Save the profile (and optionally a new goal type / target weight). When
     * the goal's targets are still `suggested`, recompute them from the new
     * profile so they stay correct; `custom` targets are never overwritten.
     * Atomic. Returns whether targets were recomputed.
     */
    saveProfileAndRetarget(
      input: ProfileInput,
      opts: { defaultWeightKg: number; goalType?: GoalType; targetWeightKg?: number | null },
    ): { retargeted: boolean } {
      const now = Date.now();
      let retargeted = false;
      db.transaction((tx) => {
        upsertProfile(tx, input, now);
        const goal = tx.select().from(goals).where(eq(goals.profileId, PROFILE_ID)).get();
        if (!goal) return;
        const goalType = opts.goalType ?? goal.goalType;
        const targetWeightKg = opts.targetWeightKg === undefined ? goal.targetWeightKg : opts.targetWeightKg;
        let next: GoalInput = { ...goal, goalType, targetWeightKg };
        if (goal.targetsSource === 'suggested') {
          const plan = suggestPlan({
            ...input,
            weightKg: currentWeightKg() ?? opts.defaultWeightKg,
            goalType,
          });
          next = { ...next, ...plan };
          retargeted = true;
        }
        upsertGoal(tx, next, now);
      });
      return { retargeted };
    },
  };
}

export type ProfileRepository = ReturnType<typeof createProfileRepository>;
