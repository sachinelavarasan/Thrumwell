import { describe, expect, it } from 'vitest';

import { calorieBalance, weightChange } from './balance.js';

describe('calorieBalance', () => {
  it('never adds exercise back to the target', () => {
    const b = calorieBalance({ target: 2200, eaten: 1500, burned: 400, tdeeKcal: 2700 });
    expect(b).toEqual({ target: 2200, eaten: 1500, burned: 400, remaining: 700, net: 1100, progress: 1500 / 2200, tdeeKcal: 2700 });
  });

  it('goes negative when over target', () => {
    expect(calorieBalance({ target: 2000, eaten: 2350, burned: 0 }).remaining).toBe(-350);
  });

  it('handles no goal and bad inputs', () => {
    const b = calorieBalance({ target: 0, eaten: -5, burned: -1 });
    expect(b.progress).toBe(0);
    expect(b.eaten).toBe(0);
    expect(b.burned).toBe(0);
    expect(b.tdeeKcal).toBeNull();
  });
});

describe('weightChange', () => {
  const day = 86_400_000;
  const t0 = Date.UTC(2026, 11, 1);

  it('needs two weigh-ins', () => {
    expect(weightChange([])).toBeNull();
    expect(weightChange([{ measuredAt: t0, weightKg: 80 }])).toBeNull();
  });

  it('compares with the latest weigh-in at least a week older', () => {
    const c = weightChange([
      { measuredAt: t0, weightKg: 81 },
      { measuredAt: t0 + 2 * day, weightKg: 80.6 },
      { measuredAt: t0 + 9 * day, weightKg: 79.9 },
      { measuredAt: t0 + 5 * day, weightKg: 80.2 },
    ]);
    expect(c).toEqual({ latestKg: 79.9, latestAt: t0 + 9 * day, changeKg: -0.7, spanDays: 7 });
  });

  it('falls back to the oldest weigh-in when history is shorter', () => {
    const c = weightChange([
      { measuredAt: t0, weightKg: 80 },
      { measuredAt: t0 + 3 * day, weightKg: 80.4 },
    ]);
    expect(c).toMatchObject({ changeKg: 0.4, spanDays: 3 });
  });
});
