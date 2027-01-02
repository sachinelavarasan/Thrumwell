import { asc, desc, inArray, lte, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { appSettings, goals, targetHistory } from '../schema.js';

export type TargetSnapshot = typeof targetHistory.$inferSelect;

/** Settings that change a day's target along with the goal. */
export const TARGET_SETTINGS = ['matchWorkoutDays', 'trainingDays'] as const;

type Targets = Omit<TargetSnapshot, 'localDate' | 'createdAt' | 'updatedAt'>;

function settingValue(rows: readonly { key: string; value: string }[], key: (typeof TARGET_SETTINGS)[number]): unknown {
  try {
    return JSON.parse(rows.find((r) => r.key === key)?.value ?? 'null');
  } catch {
    return null;
  }
}

/** The targets in effect now, and when the goal or day settings were last saved. Null before onboarding. */
function current(db: Db): { targets: Targets; since: number } | null {
  const goal = db.select().from(goals).get();
  if (!goal) return null;
  const settings = db.select().from(appSettings).where(inArray(appSettings.key, [...TARGET_SETTINGS])).all();
  const days = settingValue(settings, 'trainingDays');
  return {
    targets: {
      calorieTarget: goal.calorieTarget,
      proteinTargetG: goal.proteinTargetG,
      carbsTargetG: goal.carbsTargetG,
      fatTargetG: goal.fatTargetG,
      fiberTargetG: goal.fiberTargetG,
      tdeeKcal: goal.tdeeKcal,
      matchWorkoutDays: settingValue(settings, 'matchWorkoutDays') === true,
      trainingDays: Array.isArray(days) ? days.filter((d): d is number => Number.isInteger(d)) : [],
    },
    since: Math.max(goal.updatedAt, ...settings.map((s) => s.updatedAt)),
  };
}

const same = (a: Targets, b: Targets) =>
  (Object.keys(a) as (keyof Targets)[]).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));

/** Note the targets as of `now`. Call after every change to the goal or the day settings, in the same transaction. */
export function recordTargets(db: Db, now: number): void {
  const targets = current(db)?.targets;
  if (!targets) return;
  const localDate = toLocalDate(now);
  const inEffect = db
    .select()
    .from(targetHistory)
    .where(lte(targetHistory.localDate, localDate))
    .orderBy(desc(targetHistory.localDate))
    .limit(1)
    .get();
  if (inEffect && same(targets, inEffect)) return;
  db.insert(targetHistory)
    .values({ localDate, ...targets, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: targetHistory.localDate, set: { ...targets, updatedAt: now } })
    .run();
}

/**
 * Start the history for data from before it existed (an update, or an older
 * backup). The current targets have applied since they were last saved;
 * anything earlier was overwritten and stays unknown.
 */
export function startTargetHistory(db: Db): void {
  if (db.select({ n: sql<number>`count(*)` }).from(targetHistory).get()!.n > 0) return;
  const c = current(db);
  if (c) recordTargets(db, c.since);
}

export function createTargetRepository(db: Db) {
  return {
    /** Every recorded change, oldest first. */
    history(): TargetSnapshot[] {
      return db.select().from(targetHistory).orderBy(asc(targetHistory.localDate)).all();
    },
  };
}

export type TargetRepository = ReturnType<typeof createTargetRepository>;
