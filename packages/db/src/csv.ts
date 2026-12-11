/**
 * Spreadsheet-friendly CSV export of the user's records (plan §17): food
 * diary, workouts and weigh-ins. Times are device-local ISO-like strings.
 */
import { asc, eq } from 'drizzle-orm';

import type { Db } from './client.js';
import { bodyweightEntries, exercises, foodLogItems, foodLogs, workoutSets, workouts } from './schema.js';

export interface CsvFile {
  name: string;
  csv: string;
  rows: number;
}

type Cell = string | number | null | undefined;

/** RFC 4180 quoting; also neutralises spreadsheet formula injection. */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: readonly string[], rows: readonly Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

const pad = (n: number) => String(n).padStart(2, '0');
/** 'YYYY-MM-DD HH:MM' in device-local time. */
export function localDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function exportCsv(db: Db): CsvFile[] {
  const food = db
    .select({ l: foodLogs, i: foodLogItems })
    .from(foodLogItems)
    .innerJoin(foodLogs, eq(foodLogItems.foodLogId, foodLogs.id))
    .orderBy(asc(foodLogs.eatenAt), asc(foodLogItems.sortOrder))
    .all()
    .map(({ l, i }) => [
      l.localDate,
      localDateTime(l.eatenAt),
      l.mealType,
      i.name,
      i.quantity,
      i.unit,
      i.grams,
      i.calories,
      i.proteinG,
      i.carbsG,
      i.fatG,
      i.fiberG,
      l.source,
    ]);

  const sets = db
    .select({ w: workouts, s: workoutSets, e: exercises.name })
    .from(workouts)
    .leftJoin(workoutSets, eq(workoutSets.workoutId, workouts.id))
    .leftJoin(exercises, eq(workoutSets.exerciseId, exercises.id))
    .orderBy(asc(workouts.startedAt), asc(workoutSets.setIndex))
    .all()
    .map(({ w, s, e }) => [
      w.localDate,
      localDateTime(w.startedAt),
      w.type,
      w.title,
      e,
      s ? s.setIndex + 1 : null,
      s?.reps,
      s?.weightKg,
      s?.durationSec,
      s?.distanceKm,
      s?.avgHeartRate,
      w.durationMin,
      w.estCalories,
      w.source,
    ]);

  const weights = db
    .select()
    .from(bodyweightEntries)
    .orderBy(asc(bodyweightEntries.measuredAt))
    .all()
    .map((b) => [b.localDate, localDateTime(b.measuredAt), b.weightKg, b.source, b.note]);

  return [
    {
      name: 'food-diary.csv',
      rows: food.length,
      csv: toCsv(['date', 'time', 'meal', 'food', 'quantity', 'unit', 'grams', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'source'], food),
    },
    {
      name: 'workouts.csv',
      rows: sets.length,
      csv: toCsv(
        ['date', 'time', 'type', 'title', 'exercise', 'set', 'reps', 'weight_kg', 'duration_sec', 'distance_km', 'avg_hr', 'workout_min', 'workout_kcal_est', 'source'],
        sets,
      ),
    },
    { name: 'weight.csv', rows: weights.length, csv: toCsv(['date', 'time', 'weight_kg', 'source', 'note'], weights) },
  ];
}
