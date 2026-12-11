import { describe, expect, it } from 'vitest';
import { projectGoalDate } from './goal.js';

const WEEK_MS = 7 * 24 * 3600 * 1000;
const FROM = Date.UTC(2026, 0, 1);

describe('projectGoalDate', () => {
  it('projects a finish date when the trend moves toward the target', () => {
    const p = projectGoalDate({
      currentKg: 82,
      targetKg: 78,
      weeklyRateKg: -0.5,
      from: FROM,
    });
    expect(p).not.toBeNull();
    expect(p!.weeksRemaining).toBeCloseTo(8);
    expect(p!.date).toBe(FROM + 8 * WEEK_MS);
  });

  it('is null when the trend is flat', () => {
    expect(
      projectGoalDate({ currentKg: 82, targetKg: 78, weeklyRateKg: 0 }),
    ).toBeNull();
  });

  it('is null when the trend heads away from the target', () => {
    expect(
      projectGoalDate({ currentKg: 82, targetKg: 78, weeklyRateKg: 0.3 }),
    ).toBeNull();
  });

  it('returns zero weeks when already at the target', () => {
    const p = projectGoalDate({
      currentKg: 78,
      targetKg: 78,
      weeklyRateKg: -0.4,
      from: FROM,
    });
    expect(p).toEqual({ weeksRemaining: 0, date: FROM });
  });

  it('handles a bulk (gaining) goal', () => {
    const p = projectGoalDate({
      currentKg: 70,
      targetKg: 73,
      weeklyRateKg: 0.25,
      from: FROM,
    });
    expect(p!.weeksRemaining).toBeCloseTo(12);
  });
});
