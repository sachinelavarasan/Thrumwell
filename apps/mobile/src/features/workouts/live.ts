/**
 * A workout being done now, as opposed to one logged afterwards: sets are
 * ticked off, rests are timed, and every change is stored so it survives the
 * app being closed. Only ticked sets end up in the saved workout.
 */
import type { ExerciseRecord, Routine, RoutineExercise, RoutineItem, WeightUnit, WorkoutDetail } from '@thrumwell/db';
import { ROUTINE_LIMITS } from '@thrumwell/db';
import { suggestProgression, type Progression } from '@thrumwell/nutrition-core';

import { convertWeightInput, draftKey, emptySet, formatWeight, newBlock, weightInputValue, type DraftBlock, type LastSet } from './format';

export interface Rest {
  endsAt: number;
  totalSec: number;
}

export interface LiveWorkout {
  v: 1;
  routineId: string | null;
  /** Unit the draft's weights were typed in. */
  unit: WeightUnit;
  title: string;
  startedAt: number;
  /** When a set was last ticked; the workout's length when none is entered. */
  lastDoneAt: number | null;
  blocks: DraftBlock[];
  duration: string;
  notes: string;
  rest: Rest | null;
}

/** Rest after a set when neither the set nor the routine says. */
export const DEFAULT_REST_SEC = 90;
/** A longer gap means the phone was left open, not a longer workout. */
const MAX_AUTO_MINUTES = 360;

/** A block for a routine's exercise: the planned number of sets, filled from the last session where there is one. */
export function plannedBlock(item: RoutineExercise, last: readonly LastSet[], unit: WeightUnit): DraftBlock {
  const sets = Array.from({ length: item.sets }, (_, i) => {
    const from = last[i] ?? last[last.length - 1];
    return emptySet({
      reps: String(from?.reps || item.repsMin),
      weight: weightInputValue(from?.weightKg, unit),
      rest: String(item.restSec),
    });
  });
  const { sets: count, repsMin, repsMax, restSec } = item;
  return { ...newBlock(item.exercise, last, unit), sets, plan: { sets: count, repsMin, repsMax, restSec } };
}

export function startWorkout(
  routine: Routine | null,
  lastSets: (exerciseId: string) => readonly LastSet[],
  unit: WeightUnit,
  now: number,
): LiveWorkout {
  return {
    v: 1,
    routineId: routine?.id ?? null,
    unit,
    title: routine?.name ?? '',
    startedAt: now,
    lastDoneAt: null,
    blocks: (routine?.items ?? []).map((i) => plannedBlock(i, lastSets(i.exerciseId), unit)),
    duration: '',
    notes: '',
    rest: null,
  };
}

/**
 * Read back a stored workout: null when there is none or it isn't readable.
 * Keys are made anew (they restart with the app), exercises that no longer
 * exist are dropped, and a rest that is over is forgotten.
 */
export function parseLive(stored: unknown, exerciseExists: (id: string) => boolean, unit: WeightUnit, now: number): LiveWorkout | null {
  const w = stored as LiveWorkout | null;
  if (typeof w !== 'object' || w === null || w.v !== 1 || !Number.isFinite(w.startedAt) || !Array.isArray(w.blocks)) return null;
  const from: WeightUnit = w.unit === 'lb' ? 'lb' : 'kg';
  return {
    ...w,
    unit,
    blocks: w.blocks
      .filter((b) => Array.isArray(b?.sets) && exerciseExists(b.exerciseId))
      .map((b) => ({
        ...b,
        key: draftKey(),
        sets: b.sets.map((s) => ({ ...s, key: draftKey(), weight: convertWeightInput(s.weight, from, unit) })),
      })),
    rest: w.rest && w.rest.endsAt > now ? w.rest : null,
  };
}

/** Only what was ticked off. */
export const doneBlocks = (blocks: readonly DraftBlock[]): DraftBlock[] =>
  blocks.map((b) => ({ ...b, sets: b.sets.filter((s) => s.done) })).filter((b) => b.sets.length > 0);

/** The next set to do, in order. */
export function nextSet(blocks: readonly DraftBlock[]): { name: string; index: number } | null {
  for (const b of blocks) {
    const index = b.sets.findIndex((s) => !s.done);
    if (index >= 0) return { name: b.name, index };
  }
  return null;
}

/** Whole minutes from the start to the last ticked set; null when that isn't a sensible length. */
export function liveMinutes(w: Pick<LiveWorkout, 'startedAt' | 'lastDoneAt'>): number | null {
  if (w.lastDoneAt == null) return null;
  const min = Math.round((w.lastDoneAt - w.startedAt) / 60_000);
  return min >= 1 && min <= MAX_AUTO_MINUTES ? min : null;
}

/** "60 kg × 10, 10, 8", or "60 kg × 10, 65 kg × 8" when the weight changed. */
export function lastSetsText(last: readonly LastSet[], unit: WeightUnit): string | null {
  const groups: { weight: string | null; reps: number[] }[] = [];
  for (const s of last) {
    if (!s.reps) continue;
    const weight = s.weightKg ? formatWeight(s.weightKg, unit) : null;
    const open = groups[groups.length - 1];
    if (open && open.weight === weight) open.reps.push(s.reps);
    else groups.push({ weight, reps: [s.reps] });
  }
  if (groups.length === 0) return null;
  return groups.map((g) => (g.weight ? `${g.weight} × ${g.reps.join(', ')}` : `${g.reps.join(', ')} reps`)).join(', ');
}

const INCREMENT: Record<WeightUnit, number> = { kg: 2.5, lb: 5 };

export function blockSuggestion(b: DraftBlock, unit: WeightUnit): Progression | null {
  if (!b.plan || !b.last) return null;
  const last = b.last.map((s) => ({ reps: s.reps, weight: Number(weightInputValue(s.weightKg, unit)) || null }));
  return suggestProgression(last, b.plan, INCREMENT[unit]);
}

export function suggestionText(s: Progression, plan: NonNullable<DraftBlock['plan']>, unit: WeightUnit): string {
  if (s.kind === 'increase') {
    return s.weight === null
      ? `Every set reached ${plan.repsMax} reps. Try a few more, or a harder variation.`
      : `Every set reached ${plan.repsMax} reps. Try ${s.weight} ${unit}.`;
  }
  const at = s.weight === null ? '' : ` at ${s.weight} ${unit}`;
  return s.kind === 'hold'
    ? `Stay${at || ' with it'} until every set reaches ${plan.repsMin} reps.`
    : `Aim for one more rep${at}, up to ${plan.repsMax}.`;
}

// ───────────────────────────── routines ─────────────────────────────

const repRange = (i: Pick<RoutineItem, 'repsMin' | 'repsMax'>) => (i.repsMin === i.repsMax ? String(i.repsMin) : `${i.repsMin}–${i.repsMax}`);

/** "3 × 8–12 · rest 90 s" */
export const planText = (i: Pick<RoutineItem, 'sets' | 'repsMin' | 'repsMax' | 'restSec'>) =>
  `${i.sets} × ${repRange(i)}${i.restSec ? ` · rest ${i.restSec} s` : ''}`;

export const newRoutineItem = (e: Pick<ExerciseRecord, 'id' | 'name' | 'category'>): RoutineExercise => ({
  exerciseId: e.id,
  exercise: { id: e.id, name: e.name, category: e.category },
  sets: 3,
  repsMin: 8,
  repsMax: 12,
  restSec: DEFAULT_REST_SEC,
});

/** A plan like a workout that was done: its exercises, set counts and the range of reps reached. */
export function itemsFromWorkout(w: Pick<WorkoutDetail, 'blocks'>): RoutineExercise[] {
  const clamp = (n: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, Math.round(n)));
  return w.blocks
    .filter((b) => b.sets.length > 0)
    .slice(0, ROUTINE_LIMITS.exercises)
    .map((b) => {
      const reps = b.sets.flatMap((s) => (s.reps ? [s.reps] : []));
      const rests = b.sets.flatMap((s) => (s.restSec ? [s.restSec] : []));
      const base = newRoutineItem(b.exercise);
      return {
        ...base,
        sets: clamp(b.sets.length, ROUTINE_LIMITS.sets),
        repsMin: reps.length ? clamp(Math.min(...reps), ROUTINE_LIMITS.reps) : base.repsMin,
        repsMax: reps.length ? clamp(Math.max(...reps), ROUTINE_LIMITS.reps) : base.repsMax,
        restSec: rests.length ? clamp(Math.max(...rests), ROUTINE_LIMITS.restSec) : base.restSec,
      };
    });
}
