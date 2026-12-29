import { describe, expect, it } from 'vitest';
import { findInsight } from './insights.js';
import type { DayData, Targets } from './reports.js';

const targets: Targets = { calories: 2000, proteinG: 130, carbsG: 200, fatG: 60, fiberG: 30 };
/** December 2026: the 7th is a Monday. */
const day = (d: number, patch: Partial<DayData> = {}): DayData => ({
  localDate: `2026-12-${String(d).padStart(2, '0')}`,
  calories: 2000, proteinG: 130, carbsG: 200, fatG: 60, fiberG: 30, meals: 3, workouts: 0, workoutMinutes: 0, burnedKcal: 0, ...patch,
});
const range = (from: number, to: number, f: (d: number) => Partial<DayData> = () => ({})) =>
  Array.from({ length: to - from + 1 }, (_, i) => day(from + i, f(from + i)));

describe('findInsight', () => {
  it('finds lower protein on rest days', () => {
    const days = range(7, 14, (d) => (d % 2 ? { workouts: 1, proteinG: 131 } : { proteinG: 115 }));
    expect(findInsight(days, targets)).toEqual({ kind: 'protein_rest', a: { value: 115, days: 4 }, b: { value: 131, days: 4 } });
  });

  it('finds higher weekend calories', () => {
    const weekend = [12, 13, 19, 20];
    const found = findInsight(range(7, 20, (d) => ({ calories: weekend.includes(d) ? 2500 : 2000 })), targets);
    expect(found).toEqual({ kind: 'calories_weekend', a: { value: 2500, days: 4 }, b: { value: 2000, days: 10 } });
  });

  it('falls back to protein against the target', () => {
    expect(findInsight(range(7, 11, () => ({ proteinG: 90 })), targets)).toMatchObject({ kind: 'protein_low', a: { value: 90 }, b: { value: 130 } });
    expect(findInsight(range(7, 11, () => ({ proteinG: 90 })), null)).toBeNull();
  });

  it('stays quiet with too few days, small gaps, or unlogged days', () => {
    expect(findInsight([], targets)).toBeNull();
    expect(findInsight(range(7, 13, (d) => (d > 10 ? { workouts: 1, proteinG: 200 } : { proteinG: 120 })), null)).toBeNull();
    expect(findInsight(range(7, 14, (d) => (d % 2 ? { workouts: 1, proteinG: 135 } : { proteinG: 126 })), targets)).toBeNull();
    // Four empty rest days are missing data, not zero-protein days.
    expect(findInsight(range(7, 14, (d) => (d % 2 ? { workouts: 1 } : { calories: 0, proteinG: 0, meals: 0 })), targets)).toBeNull();
  });
});
