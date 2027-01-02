import { describe, expect, it } from 'vitest';
import { suggestProgression } from './progression.js';

const plan = { sets: 3, repsMin: 8, repsMax: 12 };
const sets = (weight: number | null, ...reps: number[]) => reps.map((r) => ({ reps: r, weight }));

describe('suggestProgression', () => {
  it('adds weight once every planned set reaches the top of the range', () => {
    expect(suggestProgression(sets(60, 12, 12, 12), plan, 2.5)).toEqual({ kind: 'increase', weight: 62.5 });
    expect(suggestProgression(sets(60, 12, 13, 12, 12), plan, 2.5)).toEqual({ kind: 'increase', weight: 62.5 });
    expect(suggestProgression(sets(null, 12, 12, 12), plan, 2.5)).toEqual({ kind: 'increase', weight: null });
  });

  it('adds reps first, also when sets were skipped', () => {
    expect(suggestProgression(sets(60, 12, 11, 9), plan, 2.5)).toEqual({ kind: 'reps', weight: 60 });
    expect(suggestProgression(sets(60, 12, 12), plan, 2.5)).toEqual({ kind: 'reps', weight: 60 });
  });

  it('holds the weight below the range', () => {
    expect(suggestProgression(sets(60, 10, 8, 7), plan, 2.5)).toEqual({ kind: 'hold', weight: 60 });
  });

  it('says nothing without a comparable last session', () => {
    expect(suggestProgression([], plan, 2.5)).toBeNull();
    expect(suggestProgression([{ reps: null, weight: 60 }], plan, 2.5)).toBeNull();
    expect(suggestProgression([...sets(40, 12), ...sets(60, 12, 12)], plan, 2.5)).toBeNull();
  });
});
