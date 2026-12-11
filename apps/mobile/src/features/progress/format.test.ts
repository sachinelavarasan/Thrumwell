import { describe, expect, it } from '@jest/globals';

import { monthGrid } from '@/features/workouts/format';

import { compareWeeks, formatChange, formatLength, formatLengthChange, rangeStart, weekLabel } from './format';

describe('progress formatting', () => {
  it('compares weeks only with enough logged days', () => {
    const wk = (daysLogged: number, calories: number) => ({ daysLogged, average: { calories } });
    expect(compareWeeks(wk(4, 2100), wk(5, 1980))).toBe('120 kcal/day more than last week');
    expect(compareWeeks(wk(3, 1500), wk(7, 2750))).toBe('1,250 kcal/day less than last week');
    expect(compareWeeks(wk(4, 2004), wk(4, 2000))).toBe('About the same as last week');
    expect(compareWeeks(wk(2, 2100), wk(5, 1980))).toBeNull();
    expect(compareWeeks({ daysLogged: 0, average: null }, wk(5, 1980))).toBeNull();
  });

  it('labels weeks across month and year boundaries', () => {
    expect(weekLabel('2026-12-07')).toBe('7–13 Dec 2026');
    expect(weekLabel('2026-11-30')).toBe('30 Nov – 6 Dec 2026');
    expect(weekLabel('2026-12-28')).toBe('28 Dec 2026 – 3 Jan 2027');
  });

  it('formats signed changes in the user unit', () => {
    expect(formatChange(-0.64, 'kg')).toBe('−0.6 kg');
    expect(formatChange(0.4, 'kg')).toBe('+0.4 kg');
    expect(formatChange(0.02, 'kg')).toBe('No change');
    expect(formatChange(-1, 'lb')).toBe('−2.2 lb');
    expect(formatLength(88.9, 'in')).toBe('35 in');
    expect(formatLengthChange(-2.54, 'in')).toBe('−1 in');
  });

  it('computes history range starts', () => {
    expect(rangeStart('1m', '2026-12-11')).toBe('2026-11-12');
    expect(rangeStart('all', '2026-12-11')).toBe('');
  });

  it('builds Sunday-first month grids', () => {
    // 1 Dec 2026 is a Tuesday → two blanks before it when weeks start on Sunday.
    expect(monthGrid('2026-12', 0)[0]).toEqual([
      null,
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ]);
  });
});
