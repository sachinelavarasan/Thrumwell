import { describe, expect, it } from 'vitest';

import { bmi, bmiCategory, goalProgress, weightTrend } from './body.js';
import { isOnTarget, macroSplit, periodWeight, summarizePeriod, type DayData } from './reports.js';

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 7).getTime();
const date = (i: number) => `2026-12-${String(i + 1).padStart(2, '0')}`;

describe('BMI', () => {
  it('computes and categorises', () => {
    expect(bmi(70, 175)).toBe(22.9);
    expect(bmi(70, 0)).toBeNull();
    expect(bmiCategory(17)).toBe('underweight');
    expect(bmiCategory(22.9)).toBe('normal');
    expect(bmiCategory(24, { asian: true })).toBe('overweight');
    expect(bmiCategory(24)).toBe('normal');
    expect(bmiCategory(28, { asian: true })).toBe('obese');
    expect(bmiCategory(31)).toBe('obese');
  });
});

describe('weight trend', () => {
  it('smooths day-to-day noise', () => {
    const raw = [80, 81, 79.6, 80.8, 79.4, 80.6, 79.2];
    const t = weightTrend(raw.map((w, i) => ({ measuredAt: T0 + i * DAY, weightKg: w })));
    expect(t[0]!.trendKg).toBe(80);
    const swings = t.slice(1).map((p, i) => Math.abs(p.trendKg - t[i]!.trendKg));
    expect(Math.max(...swings)).toBeLessThanOrEqual(0.2);
  });

  it('follows a real change and weights longer gaps more', () => {
    const daily = weightTrend([
      { measuredAt: T0, weightKg: 80 },
      { measuredAt: T0 + DAY, weightKg: 78 },
    ]);
    const weekly = weightTrend([
      { measuredAt: T0, weightKg: 80 },
      { measuredAt: T0 + 7 * DAY, weightKg: 78 },
    ]);
    expect(daily[1]!.trendKg).toBe(79.8);
    expect(weekly[1]!.trendKg).toBeLessThan(daily[1]!.trendKg);
    // Sorted output regardless of input order.
    expect(weightTrend([{ measuredAt: 2, weightKg: 1 }, { measuredAt: 1, weightKg: 2 }]).map((p) => p.measuredAt)).toEqual([1, 2]);
  });
});

describe('goal progress', () => {
  it('is the share of the way to target, clamped', () => {
    expect(goalProgress({ startKg: 80, currentKg: 77, targetKg: 74 })).toBe(0.5);
    expect(goalProgress({ startKg: 60, currentKg: 63, targetKg: 66 })).toBe(0.5);
    expect(goalProgress({ startKg: 80, currentKg: 82, targetKg: 74 })).toBe(0);
    expect(goalProgress({ startKg: 80, currentKg: 70, targetKg: 74 })).toBe(1);
    expect(goalProgress({ startKg: 70, currentKg: 70, targetKg: 70 })).toBeNull();
    expect(goalProgress({ startKg: 70, currentKg: 70, targetKg: null })).toBeNull();
  });
});

const day = (i: number, over: Partial<DayData> = {}): DayData => ({
  localDate: date(i),
  calories: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
  meals: 0,
  workouts: 0,
  workoutMinutes: 0,
  burnedKcal: 0,
  ...over,
});

describe('period summary', () => {
  const targets = { calories: 2000, proteinG: 120, carbsG: 220, fatG: 60, fiberG: 30 };

  it('averages over logged days only and counts days on target', () => {
    const days = [
      day(0, { calories: 2100, proteinG: 120, carbsG: 250, fatG: 70, fiberG: 25, meals: 3 }),
      day(1, { calories: 1500, proteinG: 90, carbsG: 180, fatG: 40, fiberG: 20, meals: 2, workouts: 1, workoutMinutes: 45, burnedKcal: 300 }),
      day(2),
      day(3, { calories: 1900, proteinG: 110, carbsG: 210, fatG: 60, fiberG: 30, meals: 3 }),
      day(4, { calories: 3000, meals: 4 }), // after "today": ignored
    ];
    const s = summarizePeriod({ from: date(0), to: date(6), today: date(3), days, targetsFor: () => targets });
    expect(s).toMatchObject({
      daysElapsed: 4,
      daysLogged: 3,
      loggingConsistency: 0.75,
      average: { calories: 1833, proteinG: 106.7, carbsG: 213.3, fatG: 56.7, fiberG: 25 },
      daysOnTarget: 2,
      daysWithTarget: 3,
      averageTargets: targets,
      totalCalories: 5500,
      totalBurnedKcal: 300,
      workouts: 1,
      workoutDays: 1,
      workoutMinutes: 45,
      workoutConsistency: 0.25,
      weight: null,
    });
    const split = s.macroSplit!;
    expect(split.protein + split.carbs + split.fat).toBeCloseTo(1, 2);
  });

  it('handles an empty period', () => {
    const s = summarizePeriod({ from: date(0), to: date(6), today: date(6), days: [0, 1, 2].map((i) => day(i)), targetsFor: () => null });
    expect(s).toMatchObject({ daysLogged: 0, average: null, macroSplit: null, daysOnTarget: 0, daysWithTarget: 0, averageTargets: null });
  });

  it('on-target band and macro split', () => {
    expect(isOnTarget(2200, 2000)).toBe(true);
    expect(isOnTarget(2201, 2000)).toBe(false);
    expect(isOnTarget(0, 2000)).toBe(false);
    expect(macroSplit({ proteinG: 100, carbsG: 100, fatG: 0 })).toEqual({ protein: 0.5, carbs: 0.5, fat: 0 });
    expect(macroSplit({ proteinG: 0, carbsG: 0, fatG: 0 })).toBeNull();
  });

  it('uses the trend before the period as the baseline', () => {
    const w = (i: number, kg: number) => ({ localDate: date(i), measuredAt: T0 + i * DAY, weightKg: kg });
    const ins = [w(0, 80), w(3, 79.5), w(8, 79), w(10, 78.6)];
    const p = periodWeight(ins, date(7), date(13))!;
    expect(p.weighIns).toBe(2);
    expect(p.startTrendKg).toBe(weightTrend(ins.slice(0, 2))[1]!.trendKg);
    expect(p.changeKg).toBeLessThan(0);
    expect(periodWeight(ins, date(14), date(20))).toBeNull();
    // No earlier reading: the first reading inside is the baseline.
    expect(periodWeight(ins, date(0), date(6))!.startTrendKg).toBe(80);
  });
});
