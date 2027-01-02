import { describe, expect, it } from '@jest/globals';
import { summarizePeriod, type DayData } from '@thrumwell/nutrition-core';

import { reportFacts, reportHtml, type ReportData } from './report';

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
