import { haversineM, type Route } from '@thrumwell/db';

export interface Split {
  /** 1-based kilometre, or the leftover distance for the last part ("0.2"). */
  label: string;
  /** Whole kilometre; false for the leftover. */
  full: boolean;
  paceMinPerKm: number;
}

/**
 * Saved routes drop points on straight stretches, so the time at a kilometre
 * boundary is read between two kept points. Beyond this gap that is a guess.
 */
const MAX_LEG_M = 250;
/** Route length and recorded distance must agree this closely. */
const MAX_MISMATCH = 0.1;
/** A shorter leftover is too little distance for a pace. */
const MIN_LAST_KM = 0.1;

/**
 * Pace for each kilometre of a tracked route, pauses left out. Null when there
 * are fewer than two whole kilometres or the times can't be read reliably.
 */
export function kmSplits(route: Route, recordedKm: number): Split[] | null {
  const legs: { m: number; ms: number }[] = [];
  for (const seg of route) {
    for (let i = 1; i < seg.length; i++) legs.push({ m: haversineM(seg[i - 1]!, seg[i]!), ms: seg[i]!.t - seg[i - 1]!.t });
  }
  const routeM = legs.reduce((n, l) => n + l.m, 0);
  if (recordedKm < 2 || routeM <= 0) return null;
  // Smoothing the line shortens it slightly: stretch it back to the recorded distance.
  const scale = (recordedKm * 1000) / routeM;
  if (Math.abs(scale - 1) > MAX_MISMATCH) return null;

  const out: Split[] = [];
  let distance = 0;
  let time = 0;
  let splitStart = 0;
  for (const leg of legs) {
    const m = leg.m * scale;
    while (distance + m >= (out.length + 1) * 1000 - 1e-6 && m > 0) {
      const boundary = (out.length + 1) * 1000;
      if (m > MAX_LEG_M) return null;
      const at = time + leg.ms * Math.min(1, (boundary - distance) / m);
      out.push({ label: String(out.length + 1), full: true, paceMinPerKm: (at - splitStart) / 60_000 });
      splitStart = at;
    }
    distance += m;
    time += leg.ms;
  }
  if (out.length < 2) return null;
  const restKm = distance / 1000 - out.length;
  if (restKm >= MIN_LAST_KM) {
    out.push({ label: restKm.toFixed(1), full: false, paceMinPerKm: (time - splitStart) / 60_000 / restKm });
  }
  return out.every((s) => s.paceMinPerKm > 0 && Number.isFinite(s.paceMinPerKm)) ? out : null;
}

/** The quickest whole kilometre. */
export const fastestSplit = (splits: readonly Split[]): Split =>
  splits.filter((s) => s.full).reduce((a, b) => (b.paceMinPerKm < a.paceMinPerKm ? b : a));
