/**
 * Strength personal records and progression (plan §9 "Personal records",
 * "Exercise-specific weight progression").
 */

export interface LoggedSet {
  reps: number | null;
  weightKg: number | null;
}

export interface Session {
  workoutId: string;
  localDate: string;
  startedAt: number;
  sets: readonly LoggedSet[];
}

const valid = (s: LoggedSet): s is { reps: number; weightKg: number | null } => (s.reps ?? 0) > 0;

/**
 * Estimated one-rep max (Epley: w × (1 + reps/30)). Only for 1–12 reps with
 * a load — beyond that the estimate is too unreliable to show.
 */
export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (!(weightKg > 0) || !(reps >= 1) || reps > 12) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export interface SessionSummary {
  workoutId: string;
  localDate: string;
  startedAt: number;
  sets: number;
  reps: number;
  /** Heaviest weight lifted for ≥ 1 rep (null if all bodyweight). */
  topWeightKg: number | null;
  /** Reps done at the top weight (best such set). */
  topWeightReps: number | null;
  bestOneRepMaxKg: number | null;
  /** Σ reps × kg. */
  volumeKg: number;
  /** Most reps in one set (useful for bodyweight exercises). */
  maxReps: number;
}

export function summarizeSession(s: Session): SessionSummary {
  const sets = s.sets.filter(valid);
  let top: { w: number; r: number } | null = null;
  let best1rm: number | null = null;
  let volume = 0;
  let reps = 0;
  let maxReps = 0;
  for (const set of sets) {
    const w = set.weightKg ?? 0;
    reps += set.reps;
    maxReps = Math.max(maxReps, set.reps);
    volume += set.reps * w;
    if (w > 0 && (!top || w > top.w || (w === top.w && set.reps > top.r))) top = { w, r: set.reps };
    const e = estimateOneRepMax(w, set.reps);
    if (e != null && (best1rm == null || e > best1rm)) best1rm = e;
  }
  return {
    workoutId: s.workoutId,
    localDate: s.localDate,
    startedAt: s.startedAt,
    sets: sets.length,
    reps,
    topWeightKg: top?.w ?? null,
    topWeightReps: top?.r ?? null,
    bestOneRepMaxKg: best1rm,
    volumeKg: Math.round(volume),
    maxReps,
  };
}

export type RecordKind = 'heaviest' | 'one_rep_max' | 'volume' | 'reps';

export interface PersonalRecord {
  kind: RecordKind;
  value: number;
  /** Reps at the heaviest weight (for 'heaviest'). */
  reps?: number | null;
  workoutId: string;
  localDate: string;
}

/**
 * All-time bests across sessions. Ties keep the earliest session (the record
 * was set the first time). 'reps' is only reported for bodyweight-only work.
 */
export function personalRecords(sessions: readonly Session[]): PersonalRecord[] {
  const summaries = [...sessions].sort((a, b) => a.startedAt - b.startedAt).map(summarizeSession);
  const best = new Map<RecordKind, PersonalRecord>();
  const consider = (kind: RecordKind, value: number | null, s: SessionSummary, reps?: number | null) => {
    if (value == null || value <= 0) return;
    const cur = best.get(kind);
    if (!cur || value > cur.value || (kind === 'heaviest' && value === cur.value && (reps ?? 0) > (cur.reps ?? 0))) {
      best.set(kind, { kind, value, reps, workoutId: s.workoutId, localDate: s.localDate });
    }
  };
  const anyWeighted = summaries.some((s) => s.topWeightKg != null);
  for (const s of summaries) {
    consider('heaviest', s.topWeightKg, s, s.topWeightReps);
    consider('one_rep_max', s.bestOneRepMaxKg, s);
    consider('volume', s.volumeKg, s);
    if (!anyWeighted) consider('reps', s.maxReps, s);
  }
  const order: RecordKind[] = ['heaviest', 'one_rep_max', 'volume', 'reps'];
  return order.flatMap((k) => (best.has(k) ? [best.get(k)!] : []));
}

/**
 * Records a given workout set *for the first time* vs everything before it
 * (used to celebrate PRs right after saving). Needs prior history to count:
 * a first-ever session isn't a "record".
 */
export function recordsSetIn(workoutId: string, sessions: readonly Session[]): PersonalRecord[] {
  const target = sessions.find((s) => s.workoutId === workoutId);
  if (!target) return [];
  const before = sessions.filter((s) => s.startedAt < target.startedAt || (s.startedAt === target.startedAt && s.workoutId < workoutId));
  if (before.length === 0) return [];
  const prior = new Map(personalRecords(before).map((r) => [r.kind, r]));
  return personalRecords([...before, target]).filter((r) => {
    if (r.workoutId !== workoutId) return false;
    const p = prior.get(r.kind);
    return !p || r.value > p.value || (r.kind === 'heaviest' && r.value === p.value && (r.reps ?? 0) > (p.reps ?? 0));
  });
}
