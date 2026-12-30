import {
  type CardioActivity,
  estimateCardioCalories,
  estimateStrengthCalories,
  isCardioActivity,
  paceMinPerKm,
  personalRecords,
  type PersonalRecord,
  recordsSetIn,
  type Session,
  type SessionSummary,
  summarizeSession,
} from '@thrumwell/nutrition-core';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { newId } from '../ids.js';
import { decodeRoute, encodeRoute, prepareRoute, type Route, routePointCount } from '../route.js';
import { type CardioIntensity, exercises, workoutRoutes, workouts, workoutSets } from '../schema.js';
import type { ExerciseRecord } from './exercises.js';

export type WorkoutRecord = typeof workouts.$inferSelect;
export type WorkoutSetRecord = typeof workoutSets.$inferSelect;

export interface StrengthSetInput {
  reps: number | null;
  weightKg: number | null;
  restSec?: number | null;
}

export interface StrengthWorkoutInput {
  startedAt: number;
  title?: string | null;
  durationMin?: number | null;
  notes?: string | null;
  exercises: { exerciseId: string; sets: StrengthSetInput[] }[];
  /** Body weight used for the calorie estimate. */
  bodyweightKg: number;
}

export interface CardioWorkoutInput {
  startedAt: number;
  exerciseId: string;
  intensity: CardioIntensity;
  durationMin: number;
  distanceKm?: number | null;
  avgHeartRate?: number | null;
  title?: string | null;
  notes?: string | null;
  bodyweightKg: number;
}

export interface WorkoutBlock {
  exercise: Pick<ExerciseRecord, 'id' | 'name' | 'category' | 'kind' | 'metKey' | 'archived'>;
  sets: WorkoutSetRecord[];
}

export interface WorkoutDetail extends WorkoutRecord {
  blocks: WorkoutBlock[];
}

export interface WorkoutSummary extends WorkoutRecord {
  exerciseNames: string[];
  setCount: number;
  distanceKm: number | null;
}

export interface WeekTotal {
  /** First day of the week, YYYY-MM-DD. */
  weekStart: string;
  minutes: number;
  workouts: number;
  kcal: number;
}

export interface CardioSessionPoint {
  workoutId: string;
  localDate: string;
  durationMin: number;
  distanceKm: number | null;
  paceMinPerKm: number | null;
  estCalories: number;
}

export class WorkoutValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkoutValidationError';
  }
}

const LIMITS = {
  reps: [1, 1000],
  weightKg: [0, 1000],
  restSec: [0, 3600],
  durationMin: [1, 1440],
  distanceKm: [0, 1000],
  heartRate: [30, 250],
} as const;

function check(name: keyof typeof LIMITS, v: number | null | undefined): number | null {
  if (v == null) return null;
  const [lo, hi] = LIMITS[name];
  if (!Number.isFinite(v) || v < lo || v > hi) throw new WorkoutValidationError(`${name} must be between ${lo} and ${hi}`);
  return v;
}

const cleanText = (s: string | null | undefined, max: number) => {
  const t = s?.trim();
  return t ? t.slice(0, max) : null;
};

/** Weight converted from lb can carry long decimals: keep grams precision. */
const roundKg = (kg: number) => Math.round(kg * 1000) / 1000;

/** First day of the week containing a YYYY-MM-DD date. `startsOn`: 1 = Monday (default), 0 = Sunday. */
export function weekStartOf(localDate: string, startsOn: 0 | 1 = 1): string {
  const [y, m, d] = localDate.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  date.setDate(date.getDate() - ((date.getDay() - startsOn + 7) % 7));
  return toLocalDate(date);
}

function addDays(localDate: string, n: number): string {
  const [y, m, d] = localDate.split('-').map(Number);
  return toLocalDate(new Date(y!, m! - 1, d! + n));
}

/**
 * Workout log: strength sessions (exercises × sets) and cardio sessions (one
 * activity row). Calories are always MET-based estimates computed here with
 * the caller's body weight, and are never added back to the food budget.
 */
export function createWorkoutRepository(db: Db) {
  const exerciseOf = (tx: Db, id: string, kind: 'strength' | 'cardio'): ExerciseRecord => {
    const e = tx.select().from(exercises).where(eq(exercises.id, id)).get();
    if (!e) throw new WorkoutValidationError('Unknown exercise');
    if (e.kind !== kind) throw new WorkoutValidationError(`${e.name} is not a ${kind} exercise`);
    return e;
  };

  /** Validate and normalise a strength input → rows + estimate. */
  function prepareStrength(tx: Db, input: StrengthWorkoutInput) {
    const durationMin = check('durationMin', input.durationMin ?? null);
    const rows: Omit<WorkoutSetRecord, 'id' | 'workoutId'>[] = [];
    const blocks: { sets: { reps: number; weightKg: number }[] }[] = [];
    for (const block of input.exercises) {
      exerciseOf(tx, block.exerciseId, 'strength');
      const sets = block.sets.filter((s) => (s.reps ?? 0) > 0);
      if (sets.length === 0) continue;
      const calc: { reps: number; weightKg: number }[] = [];
      for (const s of sets) {
        const reps = Math.round(check('reps', s.reps)!);
        const weightKg = s.weightKg == null || s.weightKg === 0 ? null : roundKg(check('weightKg', s.weightKg)!);
        const restSec = check('restSec', s.restSec == null ? null : Math.round(s.restSec));
        rows.push({
          exerciseId: block.exerciseId,
          setIndex: rows.length,
          reps,
          weightKg,
          restSec,
          durationSec: null,
          distanceKm: null,
          intensity: null,
          avgHeartRate: null,
        });
        calc.push({ reps, weightKg: weightKg ?? 0 });
      }
      blocks.push({ sets: calc });
    }
    if (rows.length === 0) throw new WorkoutValidationError('Add at least one set with reps');
    const est = estimateStrengthCalories(blocks, input.bodyweightKg, durationMin);
    return {
      workout: {
        localDate: toLocalDate(input.startedAt),
        startedAt: input.startedAt,
        type: 'strength' as const,
        title: cleanText(input.title, 80),
        durationMin: durationMin == null ? null : Math.round(durationMin),
        estCalories: est.kcal,
        notes: cleanText(input.notes, 1000),
      },
      rows,
    };
  }

  function prepareCardio(tx: Db, input: CardioWorkoutInput) {
    const e = exerciseOf(tx, input.exerciseId, 'cardio');
    const durationMin = Math.round(check('durationMin', input.durationMin)!);
    const distanceKm = check('distanceKm', input.distanceKm || null);
    const hr = check('heartRate', input.avgHeartRate == null ? null : Math.round(input.avgHeartRate));
    const activity: CardioActivity = isCardioActivity(e.metKey) ? e.metKey : 'other';
    return {
      workout: {
        localDate: toLocalDate(input.startedAt),
        startedAt: input.startedAt,
        type: 'cardio' as const,
        title: cleanText(input.title, 80),
        durationMin,
        estCalories: estimateCardioCalories({ activity, intensity: input.intensity, minutes: durationMin, bodyweightKg: input.bodyweightKg }),
        notes: cleanText(input.notes, 1000),
      },
      rows: [
        {
          exerciseId: e.id,
          setIndex: 0,
          reps: null,
          weightKg: null,
          restSec: null,
          durationSec: durationMin * 60,
          distanceKm: distanceKm == null ? null : Math.round(distanceKm * 100) / 100,
          intensity: input.intensity,
          avgHeartRate: hr,
        },
      ],
    };
  }

  function save(
    prepared: ReturnType<typeof prepareStrength> | ReturnType<typeof prepareCardio>,
    id: string | null,
    source: 'manual' | 'tracked' = 'manual',
    route?: Route,
  ): string {
    const now = Date.now();
    const workoutId = id ?? newId();
    db.transaction((tx) => {
      if (id) {
        const exists = tx.select({ id: workouts.id, source: workouts.source }).from(workouts).where(eq(workouts.id, id)).get();
        if (!exists) throw new WorkoutValidationError('Workout not found');
        // Measured live: its time and distance are what GPS recorded, not something to retype.
        if (exists.source === 'tracked') throw new WorkoutValidationError('A tracked workout can’t be edited');
        tx.update(workouts).set({ ...prepared.workout, updatedAt: now }).where(eq(workouts.id, id)).run();
        tx.delete(workoutSets).where(eq(workoutSets.workoutId, id)).run();
      } else {
        tx.insert(workouts).values({ id: workoutId, ...prepared.workout, source, createdAt: now, updatedAt: now }).run();
      }
      for (const r of prepared.rows) tx.insert(workoutSets).values({ id: newId(), workoutId, ...r }).run();
      // Only a new tracked session carries a route; it's measured, so it's never edited.
      if (!id && source === 'tracked' && route) {
        const clean = prepareRoute(route);
        const count = routePointCount(clean);
        if (count >= 2) {
          tx.insert(workoutRoutes)
            .values({ workoutId, points: encodeRoute(clean, prepared.workout.startedAt), pointCount: count, createdAt: now })
            .run();
        }
      }
    });
    return workoutId;
  }

  /** Strength sessions containing an exercise, oldest first. */
  function sessionsFor(exerciseId: string): Session[] {
    const rows = db
      .select({
        workoutId: workouts.id,
        localDate: workouts.localDate,
        startedAt: workouts.startedAt,
        reps: workoutSets.reps,
        weightKg: workoutSets.weightKg,
      })
      .from(workoutSets)
      .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
      .where(eq(workoutSets.exerciseId, exerciseId))
      .orderBy(asc(workouts.startedAt), asc(workoutSets.setIndex))
      .all();
    const map = new Map<string, Session & { sets: { reps: number | null; weightKg: number | null }[] }>();
    for (const r of rows) {
      let s = map.get(r.workoutId);
      if (!s) {
        s = { workoutId: r.workoutId, localDate: r.localDate, startedAt: r.startedAt, sets: [] };
        map.set(r.workoutId, s);
      }
      s.sets.push({ reps: r.reps, weightKg: r.weightKg });
    }
    return [...map.values()];
  }

  function summaries(list: WorkoutRecord[]): WorkoutSummary[] {
    if (list.length === 0) return [];
    const rows = db
      .select({
        workoutId: workoutSets.workoutId,
        exerciseId: workoutSets.exerciseId,
        name: exercises.name,
        distanceKm: workoutSets.distanceKm,
      })
      .from(workoutSets)
      .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
      .where(
        inArray(
          workoutSets.workoutId,
          list.map((w) => w.id),
        ),
      )
      .orderBy(asc(workoutSets.setIndex))
      .all();
    const by = new Map<string, { names: string[]; seen: Set<string>; sets: number; km: number | null }>();
    for (const r of rows) {
      const b = by.get(r.workoutId) ?? { names: [], seen: new Set<string>(), sets: 0, km: null };
      if (!b.seen.has(r.exerciseId)) {
        b.seen.add(r.exerciseId);
        b.names.push(r.name);
      }
      b.sets += 1;
      if (r.distanceKm != null) b.km = (b.km ?? 0) + r.distanceKm;
      by.set(r.workoutId, b);
    }
    return list.map((w) => {
      const b = by.get(w.id);
      return { ...w, exerciseNames: b?.names ?? [], setCount: b?.sets ?? 0, distanceKm: b?.km ?? null };
    });
  }

  const newestFirst = [desc(workouts.startedAt), desc(workouts.createdAt)] as const;

  return {
    createStrength: (input: StrengthWorkoutInput): string => save(prepareStrength(db, input), null),
    /** `tracked` for a session measured live with GPS; it can't be edited afterwards. */
    /** `route`: GPS segments of a tracked session (ignored for manual entries). */
    createCardio: (input: CardioWorkoutInput, source: 'manual' | 'tracked' = 'manual', route?: Route): string =>
      save(prepareCardio(db, input), null, source, route),
    updateStrength: (id: string, input: StrengthWorkoutInput): void => void save(prepareStrength(db, input), id),
    updateCardio: (id: string, input: CardioWorkoutInput): void => void save(prepareCardio(db, input), id),

    delete(id: string): void {
      db.delete(workouts).where(eq(workouts.id, id)).run();
    },

    get(id: string): WorkoutDetail | null {
      const w = db.select().from(workouts).where(eq(workouts.id, id)).get();
      if (!w) return null;
      const rows = db
        .select({ set: workoutSets, exercise: exercises })
        .from(workoutSets)
        .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
        .where(eq(workoutSets.workoutId, id))
        .orderBy(asc(workoutSets.setIndex))
        .all();
      const blocks: WorkoutBlock[] = [];
      const index = new Map<string, WorkoutBlock>();
      for (const { set, exercise } of rows) {
        let b = index.get(exercise.id);
        if (!b) {
          const { id: eid, name, category, kind, metKey, archived } = exercise;
          b = { exercise: { id: eid, name, category, kind, metKey, archived }, sets: [] };
          index.set(exercise.id, b);
          blocks.push(b);
        }
        b.sets.push(set);
      }
      return { ...w, blocks };
    },

    /** The GPS route of a tracked workout, or null when it has none. */
    route(id: string): Route | null {
      const row = db
        .select({ points: workoutRoutes.points, startedAt: workouts.startedAt })
        .from(workoutRoutes)
        .innerJoin(workouts, eq(workouts.id, workoutRoutes.workoutId))
        .where(eq(workoutRoutes.workoutId, id))
        .get();
      if (!row) return null;
      const route = decodeRoute(row.points, row.startedAt);
      return routePointCount(route) >= 2 ? route : null;
    },

    byDate: (localDate: string): WorkoutSummary[] =>
      summaries(db.select().from(workouts).where(eq(workouts.localDate, localDate)).orderBy(...newestFirst).all()),

    recent: (limit = 10): WorkoutSummary[] =>
      summaries(db.select().from(workouts).orderBy(...newestFirst).limit(limit).all()),

    /** Every workout in [from, to], newest first. */
    between: (from: string, to: string): WorkoutSummary[] =>
      summaries(
        db
          .select()
          .from(workouts)
          .where(and(gte(workouts.localDate, from), lte(workouts.localDate, to)))
          .orderBy(...newestFirst)
          .all(),
      ),

    /** Days in [from, to] with workouts — for calendar dots. */
    daysWithWorkouts(from: string, to: string): { localDate: string; count: number }[] {
      return db
        .select({ localDate: workouts.localDate, count: sql<number>`count(*)` })
        .from(workouts)
        .where(and(gte(workouts.localDate, from), lte(workouts.localDate, to)))
        .groupBy(workouts.localDate)
        .orderBy(asc(workouts.localDate))
        .all()
        .map((r) => ({ localDate: r.localDate, count: Number(r.count) }));
    },

    /** Totals for the `weeks` weeks ending with the week of `today`, oldest first. */
    weeklyTotals(weeks: number, today: string, startsOn: 0 | 1 = 1): WeekTotal[] {
      const last = weekStartOf(today, startsOn);
      const first = addDays(last, -7 * (weeks - 1));
      const rows = db
        .select({ localDate: workouts.localDate, durationMin: workouts.durationMin, kcal: workouts.estCalories })
        .from(workouts)
        .where(and(gte(workouts.localDate, first), lte(workouts.localDate, addDays(last, 6))))
        .all();
      const out: WeekTotal[] = Array.from({ length: weeks }, (_, i) => ({
        weekStart: addDays(first, 7 * i),
        minutes: 0,
        workouts: 0,
        kcal: 0,
      }));
      const idx = new Map(out.map((w, i) => [w.weekStart, i]));
      for (const r of rows) {
        const w = out[idx.get(weekStartOf(r.localDate, startsOn))!];
        if (!w) continue;
        w.minutes += r.durationMin ?? 0;
        w.workouts += 1;
        w.kcal += r.kcal;
      }
      return out;
    },

    // ── per-exercise ──────────────────────────────────────────────

    /** Per-session strength summaries for an exercise, oldest first (progression chart). */
    progression: (exerciseId: string): SessionSummary[] => sessionsFor(exerciseId).map(summarizeSession),

    personalRecords: (exerciseId: string): PersonalRecord[] => personalRecords(sessionsFor(exerciseId)),

    /** Cardio sessions for an exercise, oldest first. */
    cardioHistory(exerciseId: string): CardioSessionPoint[] {
      return db
        .select({
          workoutId: workouts.id,
          localDate: workouts.localDate,
          durationMin: workouts.durationMin,
          distanceKm: workoutSets.distanceKm,
          estCalories: workouts.estCalories,
        })
        .from(workoutSets)
        .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
        .where(eq(workoutSets.exerciseId, exerciseId))
        .orderBy(asc(workouts.startedAt))
        .all()
        .map((r) => ({
          ...r,
          durationMin: r.durationMin ?? 0,
          paceMinPerKm: paceMinPerKm(r.durationMin ?? 0, r.distanceKm),
        }));
    },

    /** The sets from the last session of an exercise (to prefill a new one). */
    lastSets(exerciseId: string, excludeWorkoutId?: string): { reps: number | null; weightKg: number | null }[] {
      const sessions = sessionsFor(exerciseId).filter((s) => s.workoutId !== excludeWorkoutId);
      return sessions.length ? [...sessions[sessions.length - 1]!.sets] : [];
    },

    /** Personal records set by strength workouts dated in [from, to], newest first. */
    recordsBetween(from: string, to: string): { workoutId: string; localDate: string; exerciseId: string; exerciseName: string; records: PersonalRecord[] }[] {
      const rows = db
        .selectDistinct({
          workoutId: workouts.id,
          localDate: workouts.localDate,
          startedAt: workouts.startedAt,
          exerciseId: exercises.id,
          exerciseName: exercises.name,
        })
        .from(workoutSets)
        .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
        .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
        .where(and(gte(workouts.localDate, from), lte(workouts.localDate, to), eq(exercises.kind, 'strength')))
        .orderBy(desc(workouts.startedAt))
        .all();
      const sessions = new Map<string, Session[]>();
      return rows.flatMap((r) => {
        if (!sessions.has(r.exerciseId)) sessions.set(r.exerciseId, sessionsFor(r.exerciseId));
        const records = recordsSetIn(r.workoutId, sessions.get(r.exerciseId)!);
        return records.length ? [{ workoutId: r.workoutId, localDate: r.localDate, exerciseId: r.exerciseId, exerciseName: r.exerciseName, records }] : [];
      });
    },

    /** Records first set in this workout, by exercise id (for PR badges). */
    recordsIn(workoutId: string): Record<string, PersonalRecord[]> {
      const ids = db
        .selectDistinct({ id: workoutSets.exerciseId })
        .from(workoutSets)
        .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
        .where(and(eq(workoutSets.workoutId, workoutId), eq(exercises.kind, 'strength')))
        .all();
      const out: Record<string, PersonalRecord[]> = {};
      for (const { id } of ids) {
        const r = recordsSetIn(workoutId, sessionsFor(id));
        if (r.length) out[id] = r;
      }
      return out;
    },
  };
}

export type WorkoutRepository = ReturnType<typeof createWorkoutRepository>;
