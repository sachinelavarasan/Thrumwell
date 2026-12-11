/**
 * Body metrics (plan §10): BMI, smoothed weight trend and goal progress.
 * Daily scale readings swing with water and food; the UI leads with the
 * smoothed trend rather than day-to-day changes.
 */

export type BmiCategory = 'underweight' | 'normal' | 'overweight' | 'obese';

/** BMI = kg / m², rounded to 0.1. Null for implausible input. */
export function bmi(weightKg: number, heightCm: number): number | null {
  if (!(weightKg > 0) || !(heightCm >= 50)) return null;
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/**
 * WHO adult categories. `asian` applies the WHO expert-consultation cut-offs
 * for Asian populations (overweight from 23, obese from 27.5), where health
 * risk rises at lower BMI.
 */
export function bmiCategory(value: number, opts: { asian?: boolean } = {}): BmiCategory {
  const [over, obese] = opts.asian ? [23, 27.5] : [25, 30];
  if (value < 18.5) return 'underweight';
  if (value < over) return 'normal';
  if (value < obese) return 'overweight';
  return 'obese';
}

export interface TrendInput {
  measuredAt: number;
  weightKg: number;
}

export interface TrendPoint extends TrendInput {
  /** Exponentially smoothed weight at this weigh-in, 0.1 kg. */
  trendKg: number;
}

const DAY_MS = 86_400_000;

/**
 * Exponential moving average that accounts for gaps: each weigh-in pulls the
 * trend by 1 − (1 − α)^days, so a reading after a week counts more than one
 * the next morning. α = 0.1/day damps daily noise while following real change
 * within ~2 weeks. Input in any order; output oldest first.
 */
export function weightTrend(entries: readonly TrendInput[], alphaPerDay = 0.1): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => a.measuredAt - b.measuredAt);
  const out: TrendPoint[] = [];
  let trend: number | null = null;
  let prevAt = 0;
  for (const e of sorted) {
    if (trend == null) {
      trend = e.weightKg;
    } else {
      const days = Math.max(0, (e.measuredAt - prevAt) / DAY_MS);
      const a = 1 - Math.pow(1 - alphaPerDay, Math.max(days, 0.25));
      trend += a * (e.weightKg - trend);
    }
    prevAt = e.measuredAt;
    out.push({ ...e, trendKg: Math.round(trend * 10) / 10 });
  }
  return out;
}

/**
 * Share of the way from start to target weight, 0–1 (clamped). Null when
 * there is no target, or start equals target (a maintain goal).
 */
export function goalProgress(input: { startKg: number | null; currentKg: number | null; targetKg: number | null }): number | null {
  const { startKg, currentKg, targetKg } = input;
  if (startKg == null || currentKg == null || targetKg == null) return null;
  const total = targetKg - startKg;
  if (Math.abs(total) < 0.05) return null;
  const done = (currentKg - startKg) / total;
  return Math.min(1, Math.max(0, Math.round(done * 1000) / 1000));
}
