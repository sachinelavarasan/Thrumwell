import { describe, expect, it } from 'vitest';
import { weeklyCheckin, weeklyWeightRate } from './checkin.js';
import type { WeightPoint } from './checkin.js';

const DAY = 24 * 3600 * 1000;

/** Build a straight weight line dropping `perWeekKg` per week over `days`. */
function series(startKg: number, perWeekKg: number, days: number): WeightPoint[] {
  const pts: WeightPoint[] = [];
  for (let d = 0; d <= days; d += 2) {
    pts.push({ t: d * DAY, weightKg: startKg + (perWeekKg * d) / 7 });
  }
  return pts;
}

describe('weeklyWeightRate', () => {
  it('recovers the slope of a clean line', () => {
    expect(weeklyWeightRate(series(90, -0.5, 14))).toBeCloseTo(-0.5, 5);
  });

  it('is 0 with fewer than two points', () => {
    expect(weeklyWeightRate([{ t: 0, weightKg: 80 }])).toBe(0);
  });
});

describe('weeklyCheckin', () => {
  it('holds when a cut is losing ~0.5 kg/week', () => {
    const s = weeklyCheckin(series(90, -0.5, 14), 'cut');
    expect(s.calorieAdjustment).toBe(0);
  });

  it('suggests a deficit increase when a cut has stalled', () => {
    const s = weeklyCheckin(series(90, 0, 14), 'cut');
    expect(s.calorieAdjustment).toBeLessThan(0);
  });

  it('suggests more calories when a bulk is not gaining', () => {
    const s = weeklyCheckin(series(75, 0, 14), 'bulk');
    expect(s.calorieAdjustment).toBeGreaterThan(0);
  });

  it('waits for more data when there are too few weigh-ins', () => {
    const s = weeklyCheckin(series(90, -0.5, 4).slice(0, 3), 'cut');
    expect(s.calorieAdjustment).toBe(0);
    expect(s.message).toMatch(/enough/i);
  });
});
