import type {
  CardioIntensity,
  ExerciseCategory,
  StrengthWorkoutInput,
  WeightUnit,
  WorkoutDetail,
  WorkoutSummary,
} from '@thrumwell/db';
import type { RecordKind } from '@thrumwell/nutrition-core';
import { kgToLb, lbToKg } from '@thrumwell/nutrition-core';

import { dateLabel, todayLocal } from '@/features/food/format';

/**
 * Gym weights convert without the 0.1 rounding used for body weight, so
 * 135 lb round-trips as 135 lb (stored as 61.235 kg).
 */
const exactFromKg = (kg: number, unit: WeightUnit) => (unit === 'kg' ? kg : kgToLb(kg));
const exactToKg = (v: number, unit: WeightUnit) => (unit === 'kg' ? v : lbToKg(v));

export const INTENSITY_OPTIONS: readonly { value: CardioIntensity; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'vigorous', label: 'Vigorous' },
];

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  legs: 'Legs',
  glutes: 'Glutes',
  core: 'Core',
  full_body: 'Full body',
  cardio: 'Cardio',
};

export const STRENGTH_CATEGORIES = (Object.keys(CATEGORY_LABELS) as ExerciseCategory[]).filter((c) => c !== 'cardio');

export const RECORD_LABELS: Record<RecordKind, string> = {
  heaviest: 'Heaviest',
  one_rep_max: 'Est. 1-rep max',
  volume: 'Best volume',
  reps: 'Most reps',
};

/** "45 min", "1 h 5 min", or "—" without a duration. */
export function formatDuration(min: number | null | undefined): string {
  if (!min || min <= 0) return '—';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Weight in the user's unit, at most one decimal: "62.5 kg". */
export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${Math.round(exactFromKg(kg, unit) * 10) / 10} ${unit}`;
}

/** Text field value for a stored weight (blank when bodyweight). */
export function weightInputValue(kg: number | null | undefined, unit: WeightUnit): string {
  if (kg == null || kg <= 0) return '';
  return String(Math.round(exactFromKg(kg, unit) * 100) / 100);
}

/** Pace "6:05 /km". */
export function formatPace(minPerKm: number | null): string | null {
  if (minPerKm == null || !Number.isFinite(minPerKm)) return null;
  let m = Math.floor(minPerKm);
  let s = Math.round((minPerKm - m) * 60);
  if (s === 60) {
    m += 1;
    s = 0;
  }
  return `${m}:${String(s).padStart(2, '0')} /km`;
}

/** Display title: the saved title, else derived from the exercises. */
/** Workouts read from Android Health Connect are read-only in the app. */
export function isImportedWorkout(w: { source?: string }): boolean {
  return w.source === 'health_connect';
}

/** Recorded live with GPS in the app: kept as measured, so it can be deleted but not edited. */
export function isTrackedWorkout(w: { source?: string }): boolean {
  return w.source === 'tracked';
}

export function workoutTitle(w: Pick<WorkoutSummary, 'title' | 'type' | 'exerciseNames'>): string {
  if (w.title) return w.title;
  const names = w.exerciseNames;
  if (w.type === 'cardio') return names[0] ?? 'Cardio';
  if (names.length === 0) return 'Strength workout';
  if (names.length <= 2) return names.join(', ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
}

/** Start time, e.g. "7:05 AM"; with the day ("Yesterday, 7:05 AM") for lists spanning several days. */
export function workoutWhen(w: Pick<WorkoutSummary, 'startedAt' | 'localDate'>, withDate = false, today = todayLocal()): string {
  const time = new Date(w.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return withDate ? `${dateLabel(w.localDate, today)}, ${time}` : time;
}

export function workoutSubtitle(
  w: Pick<WorkoutSummary, 'type' | 'durationMin' | 'estCalories' | 'setCount' | 'distanceKm'> & { source?: string },
): string {
  const parts: string[] = [];
  const imported = isImportedWorkout(w);
  if (imported) parts.push('Health Connect');
  if (w.durationMin) parts.push(formatDuration(w.durationMin));
  if (w.type === 'strength' && !(imported && w.setCount === 0)) parts.push(w.setCount === 1 ? '1 set' : `${w.setCount} sets`);
  if (w.distanceKm) parts.push(`${Math.round(w.distanceKm * 100) / 100} km`);
  // Non-breaking spaces, so the figure never splits across lines.
  parts.push(`≈\u00a0${w.estCalories.toLocaleString('en-US')}\u00a0kcal`);
  return parts.join(' · ');
}

// ───────────────────────────── calendar ─────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM" of a local date. */
export const monthOf = (localDate: string) => localDate.slice(0, 7);

export function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y!, m! - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthRange(ym: string): { from: string; to: string } {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y!, m!, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${pad(last)}` };
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y!, m! - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/** Weeks of a month starting on `startsOn` (1 = Monday, 0 = Sunday); days outside it are null. */
export function monthGrid(ym: string, startsOn: 0 | 1 = 1): (string | null)[][] {
  const [y, m] = ym.split('-').map(Number);
  const days = new Date(y!, m!, 0).getDate();
  const lead = (new Date(y!, m! - 1, 1).getDay() - startsOn + 7) % 7;
  const cells: (string | null)[] = [...Array<null>(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(`${ym}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// ───────────────────────────── strength draft ─────────────────────────────

export interface DraftSet {
  key: string;
  reps: string;
  weight: string;
  rest: string;
  /** Ticked off in a workout being done now. */
  done?: boolean;
}

export type LastSet = { reps: number | null; weightKg: number | null };

export interface DraftBlock {
  key: string;
  exerciseId: string;
  name: string;
  sets: DraftSet[];
  /** The last session's sets, to compare with. */
  last?: readonly LastSet[];
  /** Targets copied from the routine it was started from. */
  plan?: { sets: number; repsMin: number; repsMax: number; restSec: number };
}

let counter = 0;
export const draftKey = () => `k${++counter}`;

export const emptySet = (from?: Partial<DraftSet>): DraftSet => ({ reps: '', weight: '', rest: '', ...from, key: draftKey() });

/** A new block, prefilled from the last session's sets when there is one. */
export function newBlock(
  exercise: { id: string; name: string },
  lastSets: readonly LastSet[],
  unit: WeightUnit,
): DraftBlock {
  const sets = lastSets.length
    ? lastSets.map((s) => emptySet({ reps: s.reps ? String(s.reps) : '', weight: weightInputValue(s.weightKg, unit) }))
    : [emptySet()];
  return { key: draftKey(), exerciseId: exercise.id, name: exercise.name, sets, last: lastSets };
}

export function blocksFromWorkout(w: WorkoutDetail, unit: WeightUnit): DraftBlock[] {
  return w.blocks.map((b) => ({
    key: draftKey(),
    exerciseId: b.exercise.id,
    name: b.exercise.name,
    sets: b.sets.map((s) =>
      emptySet({
        reps: s.reps ? String(s.reps) : '',
        weight: weightInputValue(s.weightKg, unit),
        rest: s.restSec ? String(s.restSec) : '',
      }),
    ),
  }));
}

const num = (text: string): number | null | 'invalid' => {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : 'invalid';
};

/** The same typed weight in another unit; anything that isn't a number stays as typed. */
export function convertWeightInput(text: string, from: WeightUnit, to: WeightUnit): string {
  const n = num(text);
  return from === to || n === null || n === 'invalid' ? text : weightInputValue(exactToKg(n, from), to);
}

/**
 * Convert the editor draft into repository input. Sets without reps are
 * skipped (blank rows); invalid numbers are reported per set key. Weights
 * entered in lb are stored as kg to 1 g precision so they round-trip.
 */
export function draftToSets(
  blocks: readonly DraftBlock[],
  unit: WeightUnit,
): { exercises: StrengthWorkoutInput['exercises']; errors: Record<string, string>; setCount: number } {
  const errors: Record<string, string> = {};
  let setCount = 0;
  const exercises = blocks.map((b) => ({
    exerciseId: b.exerciseId,
    sets: b.sets.flatMap((s) => {
      const reps = num(s.reps);
      const weight = num(s.weight);
      const rest = num(s.rest);
      if (reps === null && weight === null && rest === null) return [];
      if (reps === 'invalid' || (reps !== null && (!Number.isInteger(reps) || reps < 1 || reps > 1000))) {
        errors[s.key] = 'Reps must be a whole number';
        return [];
      }
      if (reps === null) {
        errors[s.key] = 'Enter reps';
        return [];
      }
      if (weight === 'invalid') {
        errors[s.key] = 'Enter a valid weight';
        return [];
      }
      const weightKg = weight === null || weight === 0 ? null : Math.round(exactToKg(weight, unit) * 1000) / 1000;
      if (weightKg != null && weightKg > 1000) {
        errors[s.key] = 'Weight looks too high';
        return [];
      }
      if (rest === 'invalid' || (rest !== null && rest > 3600)) {
        errors[s.key] = 'Rest must be 0–3600 s';
        return [];
      }
      setCount += 1;
      return [{ reps, weightKg, restSec: rest }];
    }),
  }));
  return { exercises: exercises.filter((e) => e.sets.length > 0), errors, setCount };
}
