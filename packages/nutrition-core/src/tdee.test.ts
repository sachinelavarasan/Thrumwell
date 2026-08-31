import { describe, expect, it } from 'vitest';
import { bmrMifflinStJeor, suggestTargets, tdee } from './tdee.js';

describe('bmrMifflinStJeor', () => {
  it('matches the known value for a 30yo male, 80kg, 180cm', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 800 + 1125 - 150 + 5 = 1780
    expect(bmrMifflinStJeor({ sex: 'male', weightKg: 80, heightCm: 180, ageYears: 30 })).toBe(1780);
  });

  it('matches the known value for a 30yo female, 65kg, 165cm', () => {
    // 10*65 + 6.25*165 - 5*30 - 161 = 650 + 1031.25 - 150 - 161 = 1370.25
    expect(bmrMifflinStJeor({ sex: 'female', weightKg: 65, heightCm: 165, ageYears: 30 })).toBeCloseTo(1370.25);
  });
});

describe('tdee', () => {
  it('applies the moderate activity multiplier', () => {
    const value = tdee({ sex: 'male', weightKg: 80, heightCm: 180, ageYears: 30, activityLevel: 'moderate' });
    expect(value).toBeCloseTo(1780 * 1.55); // 2759
  });
});

describe('suggestTargets', () => {
  it('cuts 500 kcal and sets protein at 2.2 g/kg', () => {
    const t = suggestTargets({ tdeeKcal: 2759, weightKg: 80, goalType: 'cut' });
    expect(t.calorieTarget).toBe(2259);
    expect(t.proteinTargetG).toBe(176); // 80 * 2.2
    expect(t.fatTargetG).toBe(64); // 80 * 0.8
    // carbs fill the rest: (2259 - 176*4 - 64*9) / 4 = (2259 - 704 - 576)/4 = 244.75 -> 245
    expect(t.carbsTargetG).toBe(245);
  });

  it('bulk adds 300 kcal', () => {
    const t = suggestTargets({ tdeeKcal: 2759, weightKg: 80, goalType: 'bulk' });
    expect(t.calorieTarget).toBe(3059);
  });

  it('never returns negative carbs', () => {
    const t = suggestTargets({ tdeeKcal: 800, weightKg: 120, goalType: 'cut' });
    expect(t.carbsTargetG).toBeGreaterThanOrEqual(0);
  });
});
