import { desc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { appSettings, exercises, workoutRoutines, type RoutineItem } from '../schema.js';
import type { ExerciseRecord } from './exercises.js';

export type RoutineExercise = RoutineItem & { exercise: Pick<ExerciseRecord, 'id' | 'name' | 'category'> };

export interface Routine {
  id: string;
  name: string;
  lastUsedAt: number | null;
  items: RoutineExercise[];
}

export interface RoutineInput {
  name: string;
  items: readonly RoutineItem[];
}

export const ROUTINE_LIMITS = {
  sets: { min: 1, max: 10 },
  reps: { min: 1, max: 50 },
  restSec: { min: 0, max: 600 },
  exercises: 20,
} as const;

/** The workout being done right now. Device state, so the `__` prefix keeps it out of backups. */
export const LIVE_WORKOUT_KEY = '__live_workout';

const within = (v: unknown, { min, max }: { min: number; max: number }) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export function isRoutineItem(v: unknown): v is RoutineItem {
  if (typeof v !== 'object' || v === null) return false;
  const i = v as RoutineItem;
  return (
    typeof i.exerciseId === 'string' &&
    within(i.sets, ROUTINE_LIMITS.sets) &&
    within(i.repsMin, ROUTINE_LIMITS.reps) &&
    within(i.repsMax, ROUTINE_LIMITS.reps) &&
    i.repsMin <= i.repsMax &&
    within(i.restSec, ROUTINE_LIMITS.restSec)
  );
}

/**
 * Workout routines: an ordered plan of exercises, sets, rep range and rest.
 * A workout started from one copies it, so editing or deleting a routine
 * never changes a workout that was already done.
 */
export function createRoutineRepository(db: Db) {
  /** Add exercise names; entries that are damaged or whose exercise is gone (a partial restore) are left out. */
  const resolve = (items: readonly unknown[]): RoutineExercise[] => {
    const valid = items.filter(isRoutineItem);
    if (valid.length === 0) return [];
    const rows = db
      .select({ id: exercises.id, name: exercises.name, category: exercises.category })
      .from(exercises)
      .where(inArray(exercises.id, valid.map((i) => i.exerciseId)))
      .all();
    return valid.flatMap((i) => {
      const exercise = rows.find((r) => r.id === i.exerciseId);
      return exercise ? [{ ...i, exercise }] : [];
    });
  };
  const toRoutine = (r: typeof workoutRoutines.$inferSelect): Routine => ({
    id: r.id,
    name: r.name,
    lastUsedAt: r.lastUsedAt,
    items: resolve(Array.isArray(r.items) ? r.items : []),
  });

  const repo = {
    resolve,

    /** Most recently done first, then newest. */
    list(): Routine[] {
      return db
        .select()
        .from(workoutRoutines)
        .orderBy(desc(sql`coalesce(${workoutRoutines.lastUsedAt}, 0)`), desc(workoutRoutines.createdAt))
        .all()
        .map(toRoutine);
    },

    get(id: string): Routine | null {
      const row = db.select().from(workoutRoutines).where(eq(workoutRoutines.id, id)).get();
      return row ? toRoutine(row) : null;
    },

    /** Create, or replace the one with `id`. Returns its id. */
    save(input: RoutineInput, id?: string): string {
      const name = input.name.trim().slice(0, 80);
      if (!name) throw new Error('A routine needs a name');
      if (input.items.length === 0) throw new Error('A routine needs at least one exercise');
      if (input.items.length > ROUTINE_LIMITS.exercises || !input.items.every(isRoutineItem)) throw new Error('Invalid routine');
      const items = input.items.map(({ exerciseId, sets, repsMin, repsMax, restSec }) => ({ exerciseId, sets, repsMin, repsMax, restSec }));
      if (resolve(items).length !== items.length) throw new Error('Unknown exercise');
      const now = Date.now();
      if (id) {
        if (!repo.get(id)) throw new Error('Routine not found');
        db.update(workoutRoutines).set({ name, items, updatedAt: now }).where(eq(workoutRoutines.id, id)).run();
        return id;
      }
      const created = newId();
      db.insert(workoutRoutines).values({ id: created, name, items, createdAt: now, updatedAt: now }).run();
      return created;
    },

    delete(id: string): void {
      db.delete(workoutRoutines).where(eq(workoutRoutines.id, id)).run();
    },

    markUsed(id: string, at: number = Date.now()): void {
      db.update(workoutRoutines).set({ lastUsedAt: at }).where(eq(workoutRoutines.id, id)).run();
    },

    /** The unfinished workout as the app stored it, or null. The caller checks its shape. */
    live(): unknown {
      const row = db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, LIVE_WORKOUT_KEY)).get();
      try {
        return row ? JSON.parse(row.value) : null;
      } catch {
        return null;
      }
    },

    saveLive(workout: unknown): void {
      const value = JSON.stringify(workout);
      const updatedAt = Date.now();
      db.insert(appSettings)
        .values({ key: LIVE_WORKOUT_KEY, value, updatedAt })
        .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt } })
        .run();
    },

    clearLive(): void {
      db.delete(appSettings).where(eq(appSettings.key, LIVE_WORKOUT_KEY)).run();
    },
  };
  return repo;
}

export type RoutineRepository = ReturnType<typeof createRoutineRepository>;
