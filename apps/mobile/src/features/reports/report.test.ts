import { describe, expect, it } from '@jest/globals';
import { summarizePeriod, type DayData } from '@thrumwell/nutrition-core';

import { shiftDate } from '@/features/food/format';
import { periodLabel } from '@/features/progress/format';

import { MAX_RANGE_DAYS, presetOf, presetRange, withEnd } from './range';
import { calorieBars, reportFacts, reportHtml, type ReportData } from './report';

const T = { calories: 2000, proteinG: 100, carbsG: 200, fatG: 60, fiberG: 30 };
const date = (i: number) => `2026-12-${21 + i}`;
const days: DayData[] = Array.from({ length: 7 }, (_, i) => ({
  localDate: date(i), calories: i < 2 ? 2000 : 0, proteinG: 90, carbsG: 200, fatG: 60, fiberG: 20, meals: i < 2 ? 3 : 0, workouts: 0, workoutMinutes: 0, burnedKcal: 0,
}));
const make = (today = '2027-01-02'): ReportData => ({
  title: 'Weekly report', period: '21–27 Dec 2026', key: date(0), today, days, targetsFor: () => T, unit: 'kg', workouts: [],
  records: [{ exerciseName: 'Row <script>alert(1)</script>', localDate: date(1) }],
  summary: summarizePeriod({
    from: date(0), to: date(6), today, days, targetsFor: () => T,
    weighIns: [80, 79].map((weightKg, i) => ({ localDate: date(i * 5), weightKg, measuredAt: Date.parse(date(i * 5)) })),
  }),
});

describe('shared report', () => {
  it('leaves weight out unless asked', () => {
    expect(reportFacts(make(), false).some((f) => f.label === 'Weight trend')).toBe(false);
    expect(reportHtml(make(), false)).not.toMatch(/weight trend/i);
    expect(reportHtml(make(), true)).toMatch(/Weight trend/);
  });

  it('never lets a name become markup, and loads nothing from elsewhere', () => {
    const html = reportHtml(make(), true);
    expect(html).toContain('Row &lt;script&gt;');
    expect(html).not.toMatch(/<script|https?:|src=/);
  });

  it('lists only days up to today and says so', () => {
    const html = reportHtml(make('2026-12-23'), false);
    expect(html).toContain('up to 23 Dec');
    expect(html).toContain('Wed 23 Dec');
    expect(html).not.toContain('Thu 24 Dec');
  });
});

describe('calorie bars', () => {
  const run = (n: number, from = '2026-01-15') =>
    Array.from({ length: n }, (_, i) => ({ ...days[0]!, localDate: shiftDate(from, i), calories: i % 2 ? 0 : 2000 }));
  const end = '2027-12-31';

  it('shows days up to a month, then averages of logged days by week, then by month', () => {
    expect(calorieBars(run(31), end)).toMatchObject({ by: 'day', title: 'Daily calories' });
    const weeks = calorieBars(run(90), end);
    expect(weeks.by).toBe('week');
    expect(weeks.data).toHaveLength(13);
    expect(weeks.data.every((b) => b.value === 2000)).toBe(true);
    const months = calorieBars(run(366), end);
    expect(months.by).toBe('month');
    expect(months.data).toHaveLength(13);
  });

  it('never has more bars than fit, whatever the length', () => {
    for (let n = 1; n <= MAX_RANGE_DAYS; n++) expect(calorieBars(run(n), end).data.length).toBeLessThanOrEqual(31);
  });

  it('leaves out days still to come', () => {
    expect(calorieBars(run(3), '2026-01-15').data.map((b) => b.value)).toEqual([2000, 0, 0]);
  });
});

describe('report dates', () => {
  const r = { from: '2026-12-01', to: '2026-12-31' };

  it('keeps the date just picked and moves the other end if it must', () => {
    expect(withEnd(r, 'from', '2026-12-10')).toEqual({ from: '2026-12-10', to: '2026-12-31' });
    expect(withEnd(r, 'to', '2026-11-20')).toEqual({ from: '2026-11-20', to: '2026-11-20' });
    expect(withEnd(r, 'from', '2027-01-02')).toEqual({ from: '2027-01-02', to: '2027-01-02' });
  });

  it('never spans more than a year', () => {
    for (const x of [withEnd(r, 'from', '2020-03-01'), withEnd(r, 'to', '2030-03-01')]) {
      expect(shiftDate(x.from, MAX_RANGE_DAYS - 1)).toBe(x.to);
    }
  });

  it('knows its presets', () => {
    expect(presetOf(presetRange('90', '2027-01-02'), '2027-01-02')).toBe('90');
    expect(presetOf(r, '2027-01-02')).toBeNull();
  });

  it('reads naturally', () => {
    expect(periodLabel('2026-12-07', '2026-12-07')).toBe('7 Dec 2026');
    expect(periodLabel('2026-12-04', '2027-01-02')).toBe('4 Dec 2026 – 2 Jan 2027');
  });
});
