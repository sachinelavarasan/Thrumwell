import { and, eq, max, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { activityLogs, type ActivityKind, workouts } from '../schema.js';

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

/**
 * Read-side activity summary for a day: logged and imported workouts plus
 * daily values from health platforms.
 */
export function createActivityRepository(db: Db) {
  return {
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
