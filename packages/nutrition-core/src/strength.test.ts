import { describe, expect, it } from 'vitest';
import {
  estimateStrengthCalories,
  strengthVolumeLoadKg,
} from './strength.js';

const ex = (sets: [number, number][]) => [
  { name: 'Squat', sets: sets.map(([reps, weightKg]) => ({ reps, weightKg })) },
];

describe('strengthVolumeLoadKg', () => {
  it('sums reps × weight across every set', () => {
    expect(strengthVolumeLoadKg(ex([[10, 60], [8, 80]]))).toBe(10 * 60 + 8 * 80);
  });
});

describe('estimateStrengthCalories', () => {
  it('is zero without sets or bodyweight', () => {
    expect(estimateStrengthCalories([], 80).kcal).toBe(0);
    expect(estimateStrengthCalories(ex([[10, 60]]), 0).kcal).toBe(0);
  });

  it('burns more when the weight goes up (same reps/sets)', () => {
    const light = estimateStrengthCalories(ex([[8, 40], [8, 40], [8, 40]]), 80).kcal;
    const heavy = estimateStrengthCalories(ex([[8, 120], [8, 120], [8, 120]]), 80).kcal;
    expect(heavy).toBeGreaterThan(light);
  });

  it('burns more when the reps go up (same weight/sets)', () => {
    const few = estimateStrengthCalories(ex([[5, 80], [5, 80]]), 80).kcal;
    const many = estimateStrengthCalories(ex([[15, 80], [15, 80]]), 80).kcal;
    expect(many).toBeGreaterThan(few);
  });

  it('still counts bodyweight-only reps', () => {
    const b = estimateStrengthCalories(ex([[12, 0], [12, 0], [10, 0]]), 75);
    expect(b.kcal).toBeGreaterThan(0);
    expect(b.volumeLoadKg).toBe(0);
    expect(b.reps).toBe(34);
  });

  it('reports the external volume load', () => {
    const b = estimateStrengthCalories(ex([[10, 100], [10, 100]]), 90);
    expect(b.volumeLoadKg).toBe(2000);
    expect(b.sets).toBe(2);
  });
});
