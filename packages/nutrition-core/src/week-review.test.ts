import { describe, expect, it } from 'vitest';
import { summarizePeriod, type DayData, type Targets } from './reports.js';
import { reviewWeek } from './week-review.js';

const T: Targets = { calories: 2000, proteinG: 100, carbsG: 200, fatG: 60, fiberG: 30 };
const date = (i: number) => `2026-12-${String(21 + i).padStart(2, '0')}`;
const day = (i: number, d: Partial<DayData> = {}): DayData => ({
  localDate: date(i), calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, meals: 0, workouts: 0, workoutMinutes: 0, burnedKcal: 0, ...d,
});
const good = { calories: 2000, proteinG: 100, fiberG: 30, meals: 3 };
const week = (f: (i: number) => Partial<DayData>) => Array.from({ length: 7 }, (_, i) => day(i, f(i)));
const weigh = (i: number, weightKg: number) => ({ localDate: date(i), weightKg, measuredAt: Date.parse(date(i)) });

function review(days: DayData[], o: { targets?: Targets | null; planned?: number; records?: string[]; weighIns?: ReturnType<typeof weigh>[]; previous?: DayData[] } = {}) {
  const targetsFor = () => (o.targets === undefined ? T : o.targets);
  const sum = (d: DayData[], w?: ReturnType<typeof weigh>[]) => summarizePeriod({ from: date(0), to: date(6), today: '2027-01-02', days: d, targetsFor, weighIns: w });
  return reviewWeek({
    summary: sum(days, o.weighIns),
    previous: o.previous ? sum(o.previous) : null,
    days, targetsFor, plannedWorkoutDays: o.planned ?? 0, recordExercises: o.records ?? [],
  });
}

describe('reviewWeek', () => {
  it('has nothing to say about an empty week', () => {
    expect(review(week(() => ({})))).toBeNull();
  });

  it('states facts and keeps a good week going', () => {
    const r = review(week((i) => ({ ...good, ...(i < 2 ? { workouts: 1, workoutMinutes: 30 } : {}) })), {
      records: ['Bench', 'Bench'], weighIns: [weigh(0, 80), weigh(6, 79)], previous: week((i) => (i === 0 ? { workouts: 1 } : {})),
    })!;
    expect(r.facts.map((f) => f.kind)).toEqual(['records', 'workouts', 'target', 'protein', 'logged', 'weight']);
    expect(r.facts[0]).toEqual({ kind: 'records', exercises: ['Bench'] });
    expect(r.facts[1]).toEqual({ kind: 'workouts', count: 2, minutes: 60, before: 1 });
    expect(r.focus).toEqual({ kind: 'keep', done: 7 });
  });

  it('does not judge food on too few days, or a single weigh-in', () => {
    const r = review(week((i) => (i < 3 ? good : {})), { weighIns: [weigh(2, 80)] })!;
    expect(r.facts).toEqual([]);
    expect(r.focus).toEqual({ kind: 'log', days: 5, done: 3 });
  });

  it('does not judge against targets that are not known', () => {
    const r = review(week(() => good), { targets: null })!;
    expect(r.facts).toEqual([{ kind: 'logged', days: 7, of: 7 }]);
    expect(r.focus.kind).toBe('keep');
  });

  it('aims one step up: training, then protein, calories, fiber', () => {
    expect(review(week((i) => ({ ...good, workouts: i < 1 ? 1 : 0 })), { planned: 3 })!.focus).toEqual({ kind: 'train', days: 2, done: 1, planned: 3 });
    expect(review(week((i) => ({ ...good, proteinG: i < 2 ? 95 : 70 })))!.focus).toEqual({ kind: 'protein', days: 3, done: 2, of: 7, shortG: 30 });
    expect(review(week((i) => ({ ...good, calories: i < 3 ? 2100 : 2600 })))!.focus).toEqual({ kind: 'target', days: 4, done: 3, of: 7 });
    expect(review(week(() => ({ ...good, fiberG: 12 })))!.focus).toEqual({ kind: 'fiber', averageG: 12, targetG: 30 });
  });

  it('never asks for more protein days than were possible', () => {
    const r = review(week((i) => (i < 4 ? good : {})))!;
    expect(r.focus).toEqual({ kind: 'log', days: 5, done: 4 });
  });
});
