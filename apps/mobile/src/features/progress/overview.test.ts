import { describe, expect, it } from '@jest/globals';
import type { BodyMeasurement } from '@thrumwell/db';
import type { DayData } from '@thrumwell/nutrition-core';

import { averageVsTarget, measurementChanges } from './overview';

const day = (localDate: string, calories: number): DayData => ({
  localDate, calories, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, meals: 1, workouts: 0, workoutMinutes: 0, burnedKcal: 0,
});

describe('averageVsTarget', () => {
  const targetFor = (d: string) => (d === '2026-12-08' ? 2200 : 2000);

  it("compares finished days with each day's own target", () => {
    const days = [day('2026-12-07', 1900), day('2026-12-08', 2100), day('2026-12-09', 0), day('2026-12-10', 300)];
    expect(averageVsTarget(days, '2026-12-10', targetFor)).toEqual({ average: 2000, days: 2, text: '100 kcal under target on average' });
  });

  it('says nothing without finished days or a target', () => {
    expect(averageVsTarget([day('2026-12-10', 300)], '2026-12-10', targetFor)).toBeNull();
    expect(averageVsTarget([day('2026-12-09', 300)], '2026-12-10', () => 0)?.text).toBe('');
  });
});

describe('measurementChanges', () => {
  const row = (patch: Partial<BodyMeasurement>) =>
    ({ waistCm: null, hipCm: null, chestCm: null, armCm: null, thighCm: null, ...patch }) as BodyMeasurement;

  it('uses the latest and first value of each site, skipping gaps', () => {
    expect(measurementChanges([row({ hipCm: 98 }), row({ waistCm: 84 }), row({ waistCm: 87 })])).toEqual([
      { site: 'waistCm', latestCm: 84, changeCm: -3 },
      { site: 'hipCm', latestCm: 98, changeCm: null },
    ]);
    expect(measurementChanges([])).toEqual([]);
  });
});
