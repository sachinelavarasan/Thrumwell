import { describe, expect, it } from '@jest/globals';

import { dayOffsets, labelIndexes, niceRange, spacedLabelIndexes } from './charts';

describe('niceRange', () => {
  it('puts every grid line on a whole step and keeps the data inside', () => {
    for (const values of [[62, 65.8, 68.4], [75.5, 78], [0.5], [1200, 2600], [40, 130], [3, 3]]) {
      const { offset, max, sections } = niceRange(values);
      expect((max / sections) % 1).toBe(0);
      expect(offset).toBeLessThanOrEqual(Math.min(...values));
      expect(offset + max).toBeGreaterThanOrEqual(Math.max(...values));
    }
    expect(niceRange([62, 68.4])).toEqual({ offset: 60, max: 10, sections: 2 });
  });
});

describe('labelIndexes', () => {
  it('always labels the last point, in equal steps, and never more than fit', () => {
    expect(labelIndexes(7, 300, 48)).toEqual([0, 2, 4, 6]);
    expect(labelIndexes(90, 200, 60)).toEqual([44, 89]);
    expect(labelIndexes(8, 300, 48)).toEqual([1, 3, 5, 7]);
    expect(labelIndexes(30, 40, 80)).toEqual([0, 29]);
    // Every day of a week, and every sixth day of a month.
    expect(labelIndexes(7, 300, 21, 8)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(labelIndexes(31, 300, 21, 8)).toEqual([0, 5, 10, 15, 20, 25, 30]);
    expect(labelIndexes(2, 300, 48)).toEqual([0, 1]);
    expect(labelIndexes(1, 300, 48)).toEqual([0]);
    expect(labelIndexes(0, 300, 48)).toEqual([]);
  });
});

describe('spacing by date', () => {
  const on = (...dates: string[]) => dates.map((date) => ({ date }));

  it('counts the days between points, across months and years', () => {
    expect(dayOffsets(on('2026-12-28', '2026-12-31', '2027-01-02'))).toEqual([0, 3, 5]);
    expect(dayOffsets(on('2026-12-28', '2026-12-28', '2026-12-30'))).toEqual([0, 0, 2]);
  });

  it('falls back to even spacing without usable dates', () => {
    expect(dayOffsets([{ date: '2026-12-28' }, {}])).toBeNull();
    expect(dayOffsets(on('2026-12-28'))).toBeNull();
    expect(dayOffsets(on('2026-12-28', '2026-12-28'))).toBeNull();
    expect(dayOffsets(on('2026-12-28', '2026-12-20'))).toBeNull();
  });

  it('labels both ends and skips labels that would collide', () => {
    expect(spacedLabelIndexes([0, 50, 60, 140, 200], 45)).toEqual([0, 2, 3, 4]);
    expect(spacedLabelIndexes([0, 10, 200], 45)).toEqual([0, 2]);
    expect(spacedLabelIndexes([0, 10], 45)).toEqual([1]);
    expect(spacedLabelIndexes([5], 45)).toEqual([0]);
    expect(spacedLabelIndexes([], 45)).toEqual([]);
  });
});
