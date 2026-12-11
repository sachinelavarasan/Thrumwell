import { describe, expect, it } from '@jest/globals';
import { bodySchema, goalSchema, targetsSchema } from './schemas';

const body = { name: ' Asha ', sex: 'female', age: '31', height: '162', weight: '68,5', activityLevel: 'light' } as const;

describe('bodySchema', () => {
  it('parses text input into numbers (comma decimals allowed)', () => {
    const r = bodySchema({ weight: 'kg', height: 'cm' }).parse(body);
    expect(r).toEqual({ name: 'Asha', sex: 'female', age: 31, height: 162, weight: 68.5, activityLevel: 'light' });
  });

  it('applies unit-specific bounds', () => {
    expect(bodySchema({ weight: 'kg', height: 'in' }).safeParse(body).success).toBe(false); // 162 in is too tall
    expect(bodySchema({ weight: 'kg', height: 'in' }).safeParse({ ...body, height: '64' }).success).toBe(true);
  });

  it('requires an adult age as a whole number', () => {
    const s = bodySchema({ weight: 'kg', height: 'cm' });
    expect(s.safeParse({ ...body, age: '15' }).success).toBe(false);
    expect(s.safeParse({ ...body, age: '30.5' }).success).toBe(false);
    expect(s.safeParse({ ...body, age: '' }).success).toBe(false);
  });
});

describe('goalSchema', () => {
  const s = goalSchema('kg', 68);
  it('treats an empty target weight as none', () => {
    expect(s.parse({ goalType: 'cut', targetWeight: '' })).toEqual({ goalType: 'cut', targetWeight: null });
  });
  it('checks the target direction against the goal', () => {
    expect(s.safeParse({ goalType: 'cut', targetWeight: '70' }).success).toBe(false);
    expect(s.safeParse({ goalType: 'bulk', targetWeight: '66' }).success).toBe(false);
    expect(s.safeParse({ goalType: 'cut', targetWeight: '62' }).success).toBe(true);
    expect(s.safeParse({ goalType: 'maintain', targetWeight: '90' }).success).toBe(true);
  });
});

describe('targetsSchema', () => {
  it('rejects unsafe calorie targets', () => {
    const t = { calorieTarget: '900', proteinTargetG: '100', carbsTargetG: '100', fatTargetG: '50', fiberTargetG: '25' };
    expect(targetsSchema.safeParse(t).success).toBe(false);
    expect(targetsSchema.safeParse({ ...t, calorieTarget: '1800' }).success).toBe(true);
  });
});
