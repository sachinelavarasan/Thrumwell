/**
 * Pure mapping from Health Connect records to Thrumwell data. No native
 * imports, so it is unit-testable and shared by the sync service.
 */
import { type ImportedSession, SEED_CARDIO, seedExerciseId, toLocalDate } from '@thrumwell/db';
import { estimateCaloriesBurned, estimateCardioCalories, isCardioActivity } from '@thrumwell/nutrition-core';

/** Health Connect ExerciseType → seed cardio exercise slug. */
const CARDIO_TYPES: Record<number, string> = {
  79: 'walking',
  82: 'walking', // wheelchair
  56: 'running',
  57: 'treadmill',
  8: 'cycling',
  9: 'stationary_bike',
  73: 'swimming',
  74: 'swimming',
  53: 'rowing',
  54: 'rowing',
  25: 'elliptical',
  37: 'hiking',
  68: 'stair_climber',
  69: 'stair_climber',
  41: 'jump_rope',
  36: 'hiit',
  10: 'hiit', // boot camp
  12: 'hiit', // burpee
  40: 'hiit', // jumping jack
  83: 'yoga',
  71: 'yoga', // stretching
  48: 'yoga', // pilates (closest low-intensity match)
  2: 'badminton',
  14: 'cricket',
  64: 'football',
  16: 'dance',
};

/** Resistance-training types: imported as strength workouts without sets. */
const STRENGTH_TYPES = new Set([70, 81, 13, 1, 3, 6, 7, 15, 17, 18, 19, 20, 21, 22, 23, 24, 30, 42, 43, 49, 67, 77]);

const LABELS: Record<number, string> = { 70: 'Strength training', 81: 'Weightlifting', 13: 'Calisthenics' };

export interface SessionInput {
  id: string;
  exerciseType: number;
  title?: string | null;
  startTime: string;
  endTime: string;
}

export interface SessionExtras {
  distanceKm: number | null;
  avgHeartRate: number | null;
  /** Active kcal Health Connect attributes to the session (null/0 = unknown). */
  activeKcal: number | null;
  bodyweightKg: number;
}

const ACTIVITY_BY_SLUG = new Map(SEED_CARDIO.map(([slug, , activity]) => [slug, activity]));

export function classifyExercise(type: number): { type: 'cardio'; slug: string } | { type: 'strength' } {
  if (STRENGTH_TYPES.has(type)) return { type: 'strength' };
  return { type: 'cardio', slug: CARDIO_TYPES[type] ?? 'other_cardio' };
}

/**
 * Build the import record. Calories come from Health Connect when it has
 * them for the session window, otherwise a moderate-intensity MET estimate.
 */
export function mapSession(rec: SessionInput, extras: SessionExtras): ImportedSession {
  const startedAt = Date.parse(rec.startTime);
  const endedAt = Date.parse(rec.endTime);
  const minutes = Math.max(1, Math.round((endedAt - startedAt) / 60_000));
  const kind = classifyExercise(rec.exerciseType);
  const measured = extras.activeKcal != null && extras.activeKcal > 0 ? extras.activeKcal : null;
  const title = rec.title?.trim() || (kind.type === 'strength' ? (LABELS[rec.exerciseType] ?? 'Strength training') : null);
  if (kind.type === 'strength') {
    return {
      externalId: rec.id,
      startedAt,
      endedAt,
      type: 'strength',
      exerciseId: null,
      title,
      distanceKm: null,
      avgHeartRate: extras.avgHeartRate,
      kcal: measured ?? estimateCaloriesBurned('strength_moderate', minutes, extras.bodyweightKg),
    };
  }
  const activity = ACTIVITY_BY_SLUG.get(kind.slug);
  return {
    externalId: rec.id,
    startedAt,
    endedAt,
    type: 'cardio',
    exerciseId: seedExerciseId(kind.slug),
    title,
    distanceKm: extras.distanceKm != null && extras.distanceKm > 0 ? extras.distanceKm : null,
    avgHeartRate: extras.avgHeartRate != null && extras.avgHeartRate > 0 ? extras.avgHeartRate : null,
    kcal:
      measured ??
      estimateCardioCalories({
        activity: isCardioActivity(activity) ? activity : 'other',
        intensity: 'moderate',
        minutes,
        bodyweightKg: extras.bodyweightKg,
      }),
  };
}

const DAY = 86_400_000;

/** Local midnight `days - 1` days before `now` (window includes today). */
export function syncWindowStart(now: number, days: number): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (days - 1)).getTime();
}

/**
 * Days to (re)read: 30 on first sync (Health Connect's default history limit),
 * otherwise since the last sync plus a day of overlap for late-arriving data.
 */
export function syncDays(now: number, lastSyncAt: number): number {
  if (!lastSyncAt) return 30;
  return Math.min(30, Math.max(2, Math.ceil((now - lastSyncAt) / DAY) + 1));
}

/** Every local date from `fromMs` through `now`. */
export function windowDates(fromMs: number, now: number): string[] {
  const out: string[] = [];
  const end = toLocalDate(now);
  const d = new Date(fromMs);
  for (let i = 0; i < 40; i++) {
    const s = toLocalDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i));
    if (s > end) break;
    out.push(s);
  }
  return out;
}
