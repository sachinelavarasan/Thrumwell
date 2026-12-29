import { and, desc, eq, gt, gte, inArray, lte, max, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { activityLogs, type ActivityKind, exercises, workouts, workoutSets } from '../schema.js';

export interface ActivityDay {
  localDate: string;
  workouts: number;
  workoutMinutes: number;
  /** Estimated kcal burned by logged workouts (MET-based estimates). */
  burnedKcal: number;
  /** Steps, or null when no source recorded any for the day. */
  steps: number | null;
  /** Distance in km from a health platform, or null. */
  distanceKm: number | null;
  /**
   * Active energy reported by a health platform, or null. Shown for
   * information only — never added to `burnedKcal` (it overlaps workouts).
   */
  activeKcal: number | null;
}

export type MoveKind = 'run' | 'walk';

/** A walk or run with a distance, however it was logged. */
export interface MoveSession {
  workoutId: string;
  title: string | null;
  source: string;
  notes: string | null;
  localDate: string;
  startedAt: number;
  durationMin: number | null;
  distanceKm: number;
}

export interface RecentMoves {
  /** Kind of the newest session; `sessions` holds only this kind. */
  kind: MoveKind;
  /** Newest first. */
  sessions: MoveSession[];
  /** The newest session went further than every earlier one (false when it is the first). */
  longestYet: boolean;
}

const MOVE_KEYS: Record<MoveKind, string> = { run: 'running', walk: 'walking' };

/**
 * Read-side activity summary for a day: logged and imported workouts plus
 * daily values from health platforms.
 */
export function createActivityRepository(db: Db) {
  const moves = (keys: string[], limit: number) =>
    db
      .select({
        workoutId: workouts.id,
        title: workouts.title,
        source: workouts.source,
        notes: workouts.notes,
        localDate: workouts.localDate,
        startedAt: workouts.startedAt,
        durationMin: workouts.durationMin,
        distanceKm: sql<number>`${workoutSets.distanceKm}`,
        metKey: exercises.metKey,
      })
      .from(workoutSets)
      .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
      .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
      .where(and(inArray(exercises.metKey, keys), gt(workoutSets.distanceKm, 0)))
      .orderBy(desc(workouts.startedAt), desc(workouts.createdAt))
      .limit(limit)
      .all();

  return {
    /** The latest walk or run, with the sessions of the same kind before it. Null when there is none. */
    recentMoves(limit = 6): RecentMoves | null {
      const newest = moves(Object.values(MOVE_KEYS), 1)[0];
      if (!newest) return null;
      const kind: MoveKind = newest.metKey === MOVE_KEYS.run ? 'run' : 'walk';
      const all = moves([MOVE_KEYS[kind]], -1);
      const earlier = all.slice(1).map((s) => s.distanceKm);
      return {
        kind,
        sessions: all.slice(0, limit).map(({ metKey: _, ...s }) => s),
        longestYet: earlier.length > 0 && earlier.every((km) => newest.distanceKm > km),
      };
    },

    /** Distance covered in workouts dated in [from, to], in km. */
    workoutDistanceKm(from: string, to: string): number {
      const r = db
        .select({ km: sql<number>`coalesce(sum(${workoutSets.distanceKm}), 0)` })
        .from(workoutSets)
        .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
        .where(and(gte(workouts.localDate, from), lte(workouts.localDate, to)))
        .get();
      return Math.round(Number(r?.km ?? 0) * 100) / 100;
    },

    day(localDate: string): ActivityDay {
      const w = db
        .select({
          count: sql<number>`count(*)`,
          minutes: sql<number>`coalesce(sum(${workouts.durationMin}), 0)`,
          kcal: sql<number>`coalesce(sum(${workouts.estCalories}), 0)`,
        })
        .from(workouts)
        .where(eq(workouts.localDate, localDate))
        .get();
      // Several sources may report the same day: take the highest rather than
      // adding them up (they usually count the same walking).
      const best = (kind: ActivityKind) =>
        db
          .select({ v: max(activityLogs.value) })
          .from(activityLogs)
          .where(and(eq(activityLogs.localDate, localDate), eq(activityLogs.kind, kind)))
          .get()?.v ?? null;
      const steps = best('steps');
      const distance = best('distance_km');
      const active = best('active_kcal');
      return {
        localDate,
        workouts: Number(w?.count ?? 0),
        workoutMinutes: Number(w?.minutes ?? 0),
        burnedKcal: Math.round(Number(w?.kcal ?? 0)),
        steps: steps == null ? null : Math.round(steps),
        distanceKm: distance == null ? null : Math.round(distance * 100) / 100,
        activeKcal: active == null ? null : Math.round(active),
      };
    },
  };
}

export type ActivityRepository = ReturnType<typeof createActivityRepository>;
