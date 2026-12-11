import { describe, expect, it } from '@jest/globals';

import { parseStepsGoal } from './steps-goal';

describe('steps goal input', () => {
  it('accepts whole numbers in range, with or without separators', () => {
    expect(parseStepsGoal('8000')).toBe(8000);
    expect(parseStepsGoal('10,000')).toBe(10000);
    expect(parseStepsGoal(' 1000 ')).toBe(1000);
  });

  it('rejects empty, tiny, huge or fractional goals', () => {
    for (const bad of ['', '999', '100001', '8000.5', 'abc']) expect(parseStepsGoal(bad)).toBeNull();
  });
});
