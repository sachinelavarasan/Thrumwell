import { describe, expect, it } from '@jest/globals';

import { draftToSets } from './format';
import { blockSuggestion, doneBlocks, itemsFromWorkout, lastSetsText, liveMinutes, parseLive, plannedBlock, startWorkout, suggestionText } from './live';

const item = { exerciseId: 'a', sets: 3, repsMin: 8, repsMax: 12, restSec: 90, exercise: { id: 'a', name: 'Press', category: 'chest' as const } };
const last = (...sets: [number, number | null][]) => sets.map(([reps, weightKg]) => ({ reps, weightKg }));

describe('live workout', () => {
  it('plans the routine’s sets from the last session', () => {
    expect(plannedBlock(item, last([10, 60], [9, 55]), 'kg').sets).toMatchObject([
      { reps: '10', weight: '60', rest: '90' },
      { reps: '9', weight: '55' },
      { reps: '9', weight: '55' },
    ]);
    expect(plannedBlock(item, [], 'kg').sets[0]).toMatchObject({ reps: '8', weight: '' });
  });

  it('saves only ticked sets', () => {
    const b = plannedBlock(item, last([10, 60]), 'kg');
    b.sets[1]!.done = true;
    expect(draftToSets(doneBlocks([b]), 'kg').setCount).toBe(1);
    expect(doneBlocks([plannedBlock(item, [], 'kg')])).toEqual([]);
  });

  it('suggests in the user’s unit', () => {
    const done = last([12, 61.235], [12, 61.235], [12, 61.235]);
    const b = plannedBlock(item, done, 'lb');
    const s = blockSuggestion(b, 'lb')!;
    expect(s).toEqual({ kind: 'increase', weight: 140 });
    expect(suggestionText(s, b.plan!, 'lb')).toBe('Every set reached 12 reps. Try 140 lb.');
  });

  it('reads a stored workout back, and refuses a broken one', () => {
    const w = startWorkout({ id: 'r', name: 'Push', lastUsedAt: null, items: [item] }, () => last([5, 61.235]), 'lb', 1000);
    w.rest = { endsAt: 5000, totalSec: 90 };
    const stored = JSON.parse(JSON.stringify(w));
    const back = parseLive(stored, () => true, 'kg', 2000)!;
    expect(back.blocks[0]!.sets[0]!.weight).toBe('61.23');
    expect(back.rest).toEqual(w.rest);
    expect(back.blocks[0]!.key).not.toBe(w.blocks[0]!.key);
    expect(parseLive(stored, () => false, 'lb', 6000)).toMatchObject({ blocks: [], rest: null });
    for (const bad of [null, 'x', {}, { v: 2 }, { v: 1, startedAt: 1 }]) expect(parseLive(bad, () => true, 'kg', 0)).toBeNull();
  });

  it('words the last session and its length', () => {
    expect(lastSetsText(last([10, 60], [8, 60], [6, 65]), 'kg')).toBe('60 kg × 10, 8, 65 kg × 6');
    expect(lastSetsText(last([15, null]), 'kg')).toBe('15 reps');
    expect(lastSetsText([], 'kg')).toBeNull();
    expect(liveMinutes({ startedAt: 0, lastDoneAt: 40 * 60_000 })).toBe(40);
    expect(liveMinutes({ startedAt: 0, lastDoneAt: 20 * 3_600_000 })).toBeNull();
    expect(liveMinutes({ startedAt: 0, lastDoneAt: null })).toBeNull();
  });

  it('turns a finished workout into a plan within the limits', () => {
    const sets = Array.from({ length: 12 }, (_, i) => ({ reps: i === 0 ? 60 : 6, restSec: null }));
    expect(itemsFromWorkout({ blocks: [{ exercise: item.exercise, sets }] } as never)).toMatchObject([
      { exerciseId: 'a', sets: 10, repsMin: 6, repsMax: 50, restSec: 90 },
    ]);
  });
});
