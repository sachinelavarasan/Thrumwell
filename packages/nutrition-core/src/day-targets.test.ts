import { describe, expect, it } from 'vitest';
import { dayTypeTargets, REST_DAY_MIN_KCAL } from './day-targets.js';
import { summarizePeriod, type DayData } from './reports.js';

const base = { calorieTarget: 2064, carbsTargetG: 229 };

describe('dayTypeTargets', () => {
  it('moves carbs to workout days', () => {
    expect(dayTypeTargets(base, 4)).toEqual({
      workout: { calorieTarget: 2152, carbsTargetG: 251 },
      rest: { calorieTarget: 1948, carbsTargetG: 200 },
      averageKcal: 2065,
    });
  });

  it('keeps the weekly average within rounding of the base target', () => {
    for (let days = 1; days <= 6; days++) {
      const t = dayTypeTargets(base, days)!;
      expect(Math.abs(t.averageKcal - base.calorieTarget)).toBeLessThanOrEqual(2);
      expect(t.workout.calorieTarget).toBeGreaterThan(t.rest.calorieTarget);
    }
  });

  it('never lowers a rest day below the minimum or carbs below zero', () => {
    expect(dayTypeTargets({ calorieTarget: 1240, carbsTargetG: 100 }, 4)!.rest.calorieTarget).toBe(REST_DAY_MIN_KCAL);
    expect(dayTypeTargets({ calorieTarget: 2000, carbsTargetG: 10 }, 4)!.rest.carbsTargetG).toBe(0);
    expect(dayTypeTargets({ calorieTarget: 1150, carbsTargetG: 100 }, 4)).toBeNull();
  });

  it('has nothing to shift with no, only, or invalid workout days', () => {
    for (const n of [0, 7, -1, 2.5]) expect(dayTypeTargets(base, n)).toBeNull();
  });
});

describe('summarizePeriod with a target per day', () => {
  it('judges each day against its own target', () => {
    const day = (localDate: string, calories: number): DayData => ({
      localDate, calories, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, meals: 1, workouts: 0, workoutMinutes: 0, burnedKcal: 0,
    });
    const input = {
      from: '2026-12-21', to: '2026-12-22', today: '2026-12-22',
      days: [day('2026-12-21', 2300), day('2026-12-22', 2300)],
      targets: { calories: 2064, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 },
    };
    expect(summarizePeriod(input).daysOnTarget).toBe(0);
    const calorieTargetFor = (d: string) => (d === '2026-12-21' ? 2152 : 1948);
    expect(summarizePeriod({ ...input, calorieTargetFor }).daysOnTarget).toBe(1);
  });
});
