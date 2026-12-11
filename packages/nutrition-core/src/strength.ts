import { MET_TABLE } from './met.js';

export interface StrengthSet {
  reps: number;
  weightKg: number;
}

export interface StrengthExercise {
  name?: string;
  sets: StrengthSet[];
}

/** Mechanical work for moving 1 kg through one rep, after muscular efficiency.
 *  ~0.5 m ROM concentric + eccentric ≈ 7.4 J; ÷ ~0.22 efficiency ≈ 33 J ≈ 0.008 kcal. */
const KCAL_PER_KG_REP = 0.008;
/** Proxy external load for an unweighted rep, as a fraction of bodyweight. */
const BODYWEIGHT_REP_FRACTION = 0.35;
/** A working set plus its rest ≈ this many minutes of elevated effort. */
const MINUTES_PER_SET = 3;

/** Total external load moved: Σ reps × weightKg (a.k.a. volume load), rounded. */
export function strengthVolumeLoadKg(
  exercises: readonly StrengthExercise[],
): number {
  let total = 0;
  for (const e of exercises) {
    for (const s of e.sets) {
      total += Math.max(0, s.reps) * Math.max(0, s.weightKg);
    }
  }
  return Math.round(total);
}

export interface StrengthBurn {
  kcal: number;
  /** External volume load (Σ reps × kg), rounded. */
  volumeLoadKg: number;
  sets: number;
  reps: number;
}

/**
 * Estimate calories for a resistance session from the actual sets. Combines:
 *  - an aerobic component (ACSM MET formula over the working time), with the
 *    MET tier picked from how heavy the average rep is vs bodyweight; and
 *  - the mechanical lifting work (effective volume load / muscular efficiency).
 * Unweighted reps fall back to a fraction of bodyweight so calisthenics count.
 * Pass `durationMin` to override the time estimate.
 */
export function estimateStrengthCalories(
  exercises: readonly StrengthExercise[],
  bodyweightKg: number,
  durationMin?: number | null,
): StrengthBurn {
  const sets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const volumeLoadKg = strengthVolumeLoadKg(exercises);
  if (sets === 0 || bodyweightKg <= 0) {
    return { kcal: 0, volumeLoadKg, sets: 0, reps: 0 };
  }

  let reps = 0;
  let effectiveWorkKg = 0; // real load, or a bodyweight proxy for unweighted reps
  for (const e of exercises) {
    for (const s of e.sets) {
      const r = Math.max(0, s.reps);
      reps += r;
      const perRep =
        s.weightKg > 0 ? s.weightKg : bodyweightKg * BODYWEIGHT_REP_FRACTION;
      effectiveWorkKg += r * perRep;
    }
  }

  const minutes =
    durationMin && durationMin > 0
      ? durationMin
      : Math.max(1, sets * MINUTES_PER_SET);

  const avgLoadRatio = reps > 0 ? effectiveWorkKg / reps / bodyweightKg : 0;
  const met =
    avgLoadRatio >= 1.0
      ? MET_TABLE.strength_vigorous
      : avgLoadRatio >= 0.5
        ? MET_TABLE.strength_moderate
        : MET_TABLE.strength_light;

  // ACSM: kcal/min = MET * 3.5 * kg / 200
  const aerobicKcal = ((met * 3.5 * bodyweightKg) / 200) * minutes;
  const mechanicalKcal = effectiveWorkKg * KCAL_PER_KG_REP;

  return {
    kcal: Math.round(aerobicKcal + mechanicalKcal),
    volumeLoadKg,
    sets,
    reps,
  };
}
