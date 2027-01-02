import { describe, expect, it } from '@jest/globals';

import { factText, focusText } from './week-review';

describe('week review wording', () => {
  it('states facts in the user’s unit', () => {
    expect(factText({ kind: 'weight', changeKg: -0.5 }, 'kg')).toBe('Weight trend −0.5 kg');
    expect(factText({ kind: 'weight', changeKg: 0 }, 'kg')).toBe('Weight trend stayed the same');
    expect(factText({ kind: 'workouts', count: 3, minutes: 95, before: 1 }, 'kg')).toBe('3 workouts, 1 h 35 min in total, 2 more than the week before');
    expect(factText({ kind: 'workouts', count: 1, minutes: 0, before: 3 }, 'kg')).toBe('1 workout');
    expect(factText({ kind: 'records', exercises: ['Bench', 'Squat'] }, 'kg')).toBe('New personal records in 2 exercises');
  });

  it('gives each focus an aim and a reason', () => {
    expect(focusText({ kind: 'train', days: 1, done: 0, planned: 3 })).toEqual({ title: 'Train on 1 day', why: 'Last week it was 0 of the 3 you planned.' });
    expect(focusText({ kind: 'protein', days: 3, done: 2, of: 6, shortG: 25 }).title).toBe('Reach your protein target on 3 days');
  });
});
