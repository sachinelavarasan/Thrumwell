import type { DayData } from '@thrumwell/nutrition-core';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { exercises, foodLogItems, foodLogs, workouts, workoutSets } from '../schema.js';

/** Every calendar date in [from, to] (inclusive), as YYYY-MM-DD. */
export function datesBetween(from: string, to: string): string[] {
  const [y, m, d] = from.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i < 400; i++) {
    const s = toLocalDate(new Date(y!, m! - 1, d! + i));
    if (s > to) break;
    out.push(s);
  }
  return out;
}

export interface WorkoutMilestones {
  /** Every workout ever logged, tracked or imported. */
  workouts: number;
  /** Furthest single run (treadmill included); null when no run has a distance. */
  longestRunKm: number | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Per-day rows for reports, aggregated in SQL from the diary and workout log
 * (the source of truth — no cached rollups). Empty days are filled with zeros.
 */
export function createReportRepository(db: Db) {
  return {
    milestones(): WorkoutMilestones {
      const total = db.select({ n: sql<number>`count(*)` }).from(workouts).get();
      const run = db
        .select({ km: sql<number | null>`max(${workoutSets.distanceKm})` })
        .from(workoutSets)
        .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
        .where(eq(exercises.metKey, 'running'))
        .get();
      return { workouts: total?.n ?? 0, longestRunKm: run?.km ? r1(run.km) : null };
    },

    days(from: string, to: string): DayData[] {
      const food = db
        .select({
          localDate: foodLogs.localDate,
          calories: sql<number>`coalesce(sum(${foodLogItems.calories}), 0)`,
          proteinG: sql<number>`coalesce(sum(${foodLogItems.proteinG}), 0)`,
          carbsG: sql<number>`coalesce(sum(${foodLogItems.carbsG}), 0)`,
          fatG: sql<number>`coalesce(sum(${foodLogItems.fatG}), 0)`,
          fiberG: sql<number>`coalesce(sum(${foodLogItems.fiberG}), 0)`,
          meals: sql<number>`count(distinct ${foodLogs.mealType})`,
        })
        .from(foodLogs)
        .innerJoin(foodLogItems, sql`${foodLogItems.foodLogId} = ${foodLogs.id}`)
        .where(and(gte(foodLogs.localDate, from), lte(foodLogs.localDate, to)))
        .groupBy(foodLogs.localDate)
        .all();
      const work = db
        .select({
          localDate: workouts.localDate,
          count: sql<number>`count(*)`,
          minutes: sql<number>`coalesce(sum(${workouts.durationMin}), 0)`,
          kcal: sql<number>`coalesce(sum(${workouts.estCalories}), 0)`,
        })
        .from(workouts)
        .where(and(gte(workouts.localDate, from), lte(workouts.localDate, to)))
        .groupBy(workouts.localDate)
        .all();
      const f = new Map(food.map((r) => [r.localDate, r]));
      const w = new Map(work.map((r) => [r.localDate, r]));
      return datesBetween(from, to).map((localDate) => {
        const a = f.get(localDate);
        const b = w.get(localDate);
        return {
          localDate,
          calories: Math.round(Number(a?.calories ?? 0)),
          proteinG: r1(Number(a?.proteinG ?? 0)),
          carbsG: r1(Number(a?.carbsG ?? 0)),
          fatG: r1(Number(a?.fatG ?? 0)),
          fiberG: r1(Number(a?.fiberG ?? 0)),
          meals: Number(a?.meals ?? 0),
          workouts: Number(b?.count ?? 0),
          workoutMinutes: Number(b?.minutes ?? 0),
          burnedKcal: Math.round(Number(b?.kcal ?? 0)),
        };
      });
    },
  };
}

export type ReportRepository = ReturnType<typeof createReportRepository>;
