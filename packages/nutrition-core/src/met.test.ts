import { describe, expect, it } from 'vitest';
import { estimateCaloriesBurned } from './met.js';

describe('estimateCaloriesBurned', () => {
  it('matches the hand calc for a 70kg person running 30 min', () => {
    // MET 9.8 -> kcal/min = 9.8 * 3.5 * 70 / 200 = 12.005 -> * 30 = 360.15 -> 360
    expect(estimateCaloriesBurned('running', 30, 70)).toBe(360);
  });

  it('scales linearly with duration', () => {
    const a = estimateCaloriesBurned('cycling_moderate', 20, 80);
    const b = estimateCaloriesBurned('cycling_moderate', 40, 80);
    expect(b).toBe(a * 2);
  });

  it('returns 0 for non-positive inputs', () => {
    expect(estimateCaloriesBurned('running', 0, 70)).toBe(0);
    expect(estimateCaloriesBurned('running', 30, 0)).toBe(0);
  });
});
