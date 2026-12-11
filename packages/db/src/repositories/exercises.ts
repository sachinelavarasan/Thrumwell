import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { type ExerciseCategory, type ExerciseKind, exercises, workouts, workoutSets } from '../schema.js';

export type ExerciseRecord = typeof exercises.$inferSelect;

export interface CustomExerciseInput {
  name: string;
  category: ExerciseCategory;
  /** For cardio: a nutrition-core CardioActivity key (defaults to 'other'). */
  metKey?: string | null;
}

export class DuplicateExerciseError extends Error {
  constructor(public readonly existingId: string) {
    super('An exercise with this name already exists');
    this.name = 'DuplicateExerciseError';
  }
}

const NAME_MAX = 60;

/**
 * Exercise library: the bundled seed (`ex:*`) plus custom exercises. Small
 * enough (~100 rows) to filter in memory, which keeps search forgiving.
 */
export function createExerciseRepository(db: Db) {
  const byName = (name: string) =>
    db
      .select()
      .from(exercises)
      .where(sql`lower(${exercises.name}) = lower(${name})`)
      .get() ?? null;

  const list = (opts: { kind?: ExerciseKind; includeArchived?: boolean } = {}): ExerciseRecord[] => {
    const conds = [];
    if (opts.kind) conds.push(eq(exercises.kind, opts.kind));
    if (!opts.includeArchived) conds.push(eq(exercises.archived, false));
    return db
      .select()
      .from(exercises)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(sql`lower(${exercises.name})`)
      .all();
  };

  return {
    list,

    get: (id: string): ExerciseRecord | null => db.select().from(exercises).where(eq(exercises.id, id)).get() ?? null,

    /** Every token must appear in the name or category; prefix matches rank first. */
    search(query: string, opts: { kind?: ExerciseKind } = {}): ExerciseRecord[] {
      const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const all = list(opts);
      if (tokens.length === 0) return all;
      const q = tokens.join(' ');
      return all
        .map((e) => {
          const name = e.name.toLowerCase();
          const hay = `${name} ${e.category.replace('_', ' ')}`;
          if (!tokens.every((t) => hay.includes(t))) return null;
          const rank = name.startsWith(q) ? 0 : name.includes(` ${q}`) || name.includes(`(${q}`) ? 1 : 2;
          return { e, rank };
        })
        .filter((x): x is { e: ExerciseRecord; rank: number } => x !== null)
        .sort((a, b) => a.rank - b.rank || a.e.name.localeCompare(b.e.name))
        .map((x) => x.e);
    },

    /** Exercises used most recently, newest first. */
    recent(limit = 8, opts: { kind?: ExerciseKind } = {}): ExerciseRecord[] {
      const rows = db
        .select({ id: workoutSets.exerciseId, last: sql<number>`max(${workouts.startedAt})` })
        .from(workoutSets)
        .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
        .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
        .where(and(eq(exercises.archived, false), opts.kind ? eq(exercises.kind, opts.kind) : undefined))
        .groupBy(workoutSets.exerciseId)
        .orderBy(desc(sql`max(${workouts.startedAt})`))
        .limit(limit)
        .all();
      const map = new Map(list({ includeArchived: true }).map((e) => [e.id, e]));
      return rows.flatMap((r) => (map.has(r.id) ? [map.get(r.id)!] : []));
    },

    /** Create a custom exercise; an archived one with the same name is revived. */
    createCustom(input: CustomExerciseInput): ExerciseRecord {
      const name = input.name.trim().replace(/\s+/g, ' ');
      if (!name || name.length > NAME_MAX) throw new RangeError(`Exercise name must be 1–${NAME_MAX} characters`);
      const kind: ExerciseKind = input.category === 'cardio' ? 'cardio' : 'strength';
      const metKey = kind === 'cardio' ? (input.metKey ?? 'other') : null;
      const existing = byName(name);
      const now = Date.now();
      if (existing) {
        if (!existing.archived) throw new DuplicateExerciseError(existing.id);
        db.update(exercises).set({ archived: false, updatedAt: now }).where(eq(exercises.id, existing.id)).run();
        return { ...existing, archived: false, updatedAt: now };
      }
      const id = newId();
      db.insert(exercises)
        .values({ id, name, category: input.category, kind, metKey, isCustom: true, archived: false, createdAt: now, updatedAt: now })
        .run();
      return db.select().from(exercises).where(eq(exercises.id, id)).get()!;
    },

    /** Hide from pickers. History keeps the link (sets reference it). */
    archive(id: string): void {
      db.update(exercises).set({ archived: true, updatedAt: Date.now() }).where(eq(exercises.id, id)).run();
    },
  };
}

export type ExerciseRepository = ReturnType<typeof createExerciseRepository>;
