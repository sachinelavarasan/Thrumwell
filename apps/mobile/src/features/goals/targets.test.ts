import { describe, expect, it } from '@jest/globals';
import { targetsSourceFor, targetsToInput } from './targets';

const plan = { calorieTarget: 2259, proteinTargetG: 176, carbsTargetG: 245, fatTargetG: 64, fiberTargetG: 32 };

describe('targets', () => {
  it('round-trips a plan through form input', () => {
    expect(targetsToInput(plan)).toEqual({
      calorieTarget: '2259',
      proteinTargetG: '176',
      carbsTargetG: '245',
      fatTargetG: '64',
      fiberTargetG: '32',
    });
  });

  it('is suggested only while every value matches the suggestion', () => {
    expect(targetsSourceFor(plan, plan)).toBe('suggested');
    expect(targetsSourceFor({ ...plan, fiberTargetG: 30 }, plan)).toBe('custom');
    expect(targetsSourceFor(plan, null)).toBe('custom');
  });
});
