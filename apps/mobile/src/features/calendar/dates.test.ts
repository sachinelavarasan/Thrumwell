import { describe, expect, it } from '@jest/globals';

import { longDateLabel, shiftWeek, stripDates } from './dates';

describe('stripDates', () => {
  it('ends today for any of the last seven days', () => {
    for (const d of ['2026-12-29', '2026-12-23']) {
      const s = stripDates(d, '2026-12-29');
      expect([s[0], s[6], s.length]).toEqual(['2026-12-23', '2026-12-29', 7]);
    }
  });

  it('moves back a week at a time and always holds the selected day', () => {
    expect(stripDates('2026-12-22', '2026-12-29')).toEqual([
      '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22',
    ]);
    expect(stripDates('2026-10-05', '2026-12-29')).toContain('2026-10-05');
  });
});

describe('shiftWeek', () => {
  it('keeps the weekday and never passes today', () => {
    expect(shiftWeek('2026-12-29', -1, '2026-12-30')).toBe('2026-12-22');
    expect(shiftWeek('2026-12-22', 1, '2026-12-30')).toBe('2026-12-29');
    expect(shiftWeek('2026-12-28', 1, '2026-12-30')).toBe('2026-12-30');
  });
});

describe('longDateLabel', () => {
  it('names today and yesterday, and adds the year only when it differs', () => {
    expect(longDateLabel('2027-01-01', '2027-01-01')).toBe('Today, 1 January');
    expect(longDateLabel('2026-12-31', '2027-01-01')).toBe('Yesterday, 31 December 2026');
    expect(longDateLabel('2026-12-28', '2026-12-30')).toBe('Monday 28 December');
    expect(longDateLabel('2025-12-28', '2026-12-30')).toBe('Sunday 28 December 2025');
  });
});
