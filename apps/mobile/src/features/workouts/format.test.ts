import { describe, expect, it } from '@jest/globals';

import {
  draftToSets,
  emptySet,
  formatDuration,
  formatPace,
  formatWeight,
  monthGrid,
  monthRange,
  newBlock,
  shiftMonth,
  weightInputValue,
  workoutTitle,
  workoutWhen,
  type DraftBlock,
} from './format';

const block = (sets: [string, string, string?][]): DraftBlock => ({
  key: 'b',
  exerciseId: 'ex:bench_press',
  name: 'Bench',
  sets: sets.map(([reps, weight, rest = '']) => emptySet({ reps, weight, rest })),
});

describe('workout formatting', () => {
  it('formats durations, pace and weights', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(65)).toBe('1 h 5 min');
    expect(formatDuration(120)).toBe('2 h');
    expect(formatDuration(null)).toBe('—');
    expect(formatPace(6.0833)).toBe('6:05 /km');
    expect(formatPace(5.999)).toBe('6:00 /km');
    expect(formatPace(null)).toBeNull();
    expect(formatWeight(61.235, 'lb')).toBe('135 lb');
    expect(formatWeight(62.5, 'kg')).toBe('62.5 kg');
    expect(weightInputValue(61.235, 'lb')).toBe('135');
    expect(weightInputValue(null, 'kg')).toBe('');
  });

  it('derives titles', () => {
    expect(workoutTitle({ title: 'Push', type: 'strength', exerciseNames: ['A'] })).toBe('Push');
    expect(workoutTitle({ title: null, type: 'strength', exerciseNames: ['A', 'B', 'C', 'D'] })).toBe('A, B +2');
    expect(workoutTitle({ title: null, type: 'cardio', exerciseNames: [] })).toBe('Cardio');
  });

  it('builds Monday-first month grids', () => {
    const grid = monthGrid('2026-12'); // 1 Dec 2026 is a Tuesday
    expect(grid[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(grid.flat().filter(Boolean)).toHaveLength(31);
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(monthRange('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('strength draft', () => {
  it('skips blank sets, converts lb exactly and reports errors per set', () => {
    const b = block([
      ['8', '135', '90'],
      ['', '', ''],
      ['10', ''],
      ['x', '50'],
      ['', '40'],
    ]);
    const r = draftToSets([b], 'lb');
    expect(r.exercises).toEqual([
      {
        exerciseId: 'ex:bench_press',
        sets: [
          { reps: 8, weightKg: 61.235, restSec: 90 },
          { reps: 10, weightKg: null, restSec: null },
        ],
      },
    ]);
    expect(r.setCount).toBe(2);
    expect(Object.values(r.errors)).toEqual(['Reps must be a whole number', 'Enter reps']);
  });

  it('drops exercises without sets', () => {
    expect(draftToSets([block([['', '']])], 'kg')).toMatchObject({ exercises: [], setCount: 0, errors: {} });
  });

  it('prefills a new block from the last session', () => {
    const b = newBlock({ id: 'x', name: 'X' }, [{ reps: 5, weightKg: 61.235 }], 'lb');
    expect(b.sets.map((s) => [s.reps, s.weight])).toEqual([['5', '135']]);
    expect(newBlock({ id: 'x', name: 'X' }, [], 'kg').sets).toHaveLength(1);
  });
});

describe('workoutWhen', () => {
  const run = { startedAt: new Date(2026, 11, 10, 7, 5).getTime(), localDate: '2026-12-10' };
  it('gives the start time, so two runs the same day are told apart', () => {
    expect(workoutWhen(run)).toBe('7:05 AM');
    expect(workoutWhen({ startedAt: new Date(2026, 11, 10, 18, 40).getTime(), localDate: '2026-12-10' })).toBe('6:40 PM');
  });
  it('adds the day for lists spanning several days', () => {
    expect(workoutWhen(run, true, '2026-12-11')).toBe('Yesterday, 7:05 AM');
    expect(workoutWhen(run, true, '2026-12-10')).toBe('Today, 7:05 AM');
  });
});
