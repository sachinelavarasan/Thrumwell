import { describe, expect, it } from 'vitest';
import { ageFromBirthYear, macroCalories, suggestPlan } from './plan.js';
import { bmrMifflinStJeor, fiberTargetFor, suggestTargets, tdee } from './tdee.js';

const NOW = new Date(2026, 5, 1);

describe('suggestPlan', () => {
  const input = {
    sex: 'male' as const,
    birthYear: 1996,
    heightCm: 180,
    weightKg: 80,
    activityLevel: 'moderate' as const,
    goalType: 'cut' as const,
  };

  it('composes bmr → tdee → targets exactly like the individual functions', () => {
    const body = { sex: 'male' as const, weightKg: 80, heightCm: 180, ageYears: 30 };
    const t = tdee({ ...body, activityLevel: 'moderate' });
    expect(suggestPlan(input, NOW)).toEqual({
      bmrKcal: Math.round(bmrMifflinStJeor(body)),
      tdeeKcal: Math.round(t),
      ...suggestTargets({ tdeeKcal: t, weightKg: 80, goalType: 'cut' }),
    });
  });

  it('matches a fixed fixture (male, 30 y, 180 cm, 80 kg, moderate, cut)', () => {
    // BMR = 10·80 + 6.25·180 − 5·30 + 5 = 1780; TDEE = 1780 × 1.55 = 2759
    expect(suggestPlan(input, NOW)).toEqual({
      bmrKcal: 1780,
      tdeeKcal: 2759,
      calorieTarget: 2259,
      proteinTargetG: 176,
      fatTargetG: 64,
      carbsTargetG: 245,
      fiberTargetG: 32,
    });
  });
});

describe('fiber target', () => {
  it('is 14 g per 1000 kcal, rounded', () => {
    expect(fiberTargetFor(2000)).toBe(28);
    expect(fiberTargetFor(2259)).toBe(32);
    expect(fiberTargetFor(0)).toBe(0);
  });
});

describe('helpers', () => {
  it('derives age from birth year', () => {
    expect(ageFromBirthYear(1996, NOW)).toBe(30);
    expect(ageFromBirthYear(2030, NOW)).toBe(0);
  });

  it('computes calories implied by macros', () => {
    expect(macroCalories({ proteinG: 176, carbsG: 245, fatG: 64 })).toBe(2260);
  });
});
