import { describe, expect, it } from '@jest/globals';

import { ACTIVE_GOAL, dailyGoalText, DISTANCE_GOAL, parseDailyGoal, STEPS_GOAL, WATER_GOAL } from './daily-goals';

describe('daily goal input', () => {
  it('accepts goals in range and stores them in the setting’s unit', () => {
    expect(parseDailyGoal('8000', STEPS_GOAL)).toBe(8000);
    expect(parseDailyGoal('10,000', STEPS_GOAL)).toBe(10000);
    expect(parseDailyGoal(' 1000 ', STEPS_GOAL)).toBe(1000);
    expect(parseDailyGoal('2.5', WATER_GOAL)).toBe(2500);
    expect(parseDailyGoal('2,25', WATER_GOAL)).toBe(2250);
    expect(parseDailyGoal('7,5', DISTANCE_GOAL)).toBe(7.5);
    expect(parseDailyGoal('1,200', ACTIVE_GOAL)).toBe(1200);
  });

  it('reads an empty field as no goal', () => {
    expect(parseDailyGoal(' ', STEPS_GOAL)).toBe(0);
    expect(dailyGoalText(0, STEPS_GOAL)).toBe('');
    expect(dailyGoalText(2250, WATER_GOAL)).toBe('2.25');
  });

  it('rejects anything out of range', () => {
    for (const bad of ['999', '100001', '8000.5', 'abc', '0']) expect(parseDailyGoal(bad, STEPS_GOAL)).toBeNull();
    for (const bad of ['0.2', '11', 'x', '0']) expect(parseDailyGoal(bad, WATER_GOAL)).toBeNull();
    expect(parseDailyGoal('20', ACTIVE_GOAL)).toBeNull();
  });
});
