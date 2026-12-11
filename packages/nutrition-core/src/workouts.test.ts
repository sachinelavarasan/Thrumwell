import { describe, expect, it } from 'vitest';

import { estimateCardioCalories, paceMinPerKm } from './cardio.js';
import { estimateOneRepMax, personalRecords, recordsSetIn, summarizeSession, type Session } from './records.js';

describe('cardio estimates', () => {
  it('uses MET by activity and intensity', () => {
    // 9.8 × 3.5 × 70 / 200 × 30 = 360.15
    expect(estimateCardioCalories({ activity: 'running', intensity: 'moderate', minutes: 30, bodyweightKg: 70 })).toBe(360);
    expect(estimateCardioCalories({ activity: 'walking', intensity: 'light', minutes: 60, bodyweightKg: 80 })).toBe(235);
    expect(estimateCardioCalories({ activity: 'walking', intensity: 'vigorous', minutes: 60, bodyweightKg: 80 })).toBeGreaterThan(
      estimateCardioCalories({ activity: 'walking', intensity: 'moderate', minutes: 60, bodyweightKg: 80 }),
    );
  });

  it('is zero without duration or weight', () => {
    expect(estimateCardioCalories({ activity: 'cycling', intensity: 'moderate', minutes: 0, bodyweightKg: 70 })).toBe(0);
    expect(estimateCardioCalories({ activity: 'cycling', intensity: 'moderate', minutes: 30, bodyweightKg: 0 })).toBe(0);
  });

  it('computes pace', () => {
    expect(paceMinPerKm(30, 5)).toBe(6);
    expect(paceMinPerKm(30, null)).toBeNull();
  });
});

describe('one-rep max', () => {
  it('uses Epley within 1–12 reps', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(100, 5)).toBe(116.7);
    expect(estimateOneRepMax(100, 13)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
  });
});

const s = (id: string, day: number, sets: [number | null, number | null][]): Session => ({
  workoutId: id,
  localDate: `2026-12-${String(day).padStart(2, '0')}`,
  startedAt: day * 1000,
  sets: sets.map(([reps, weightKg]) => ({ reps, weightKg })),
});

describe('sessions and records', () => {
  it('summarises a session, ignoring empty sets', () => {
    expect(summarizeSession(s('a', 1, [[5, 60], [5, 70], [3, 70], [null, 80], [0, 90]]))).toMatchObject({
      sets: 3,
      reps: 13,
      topWeightKg: 70,
      topWeightReps: 5,
      volumeKg: 860,
      bestOneRepMaxKg: 81.7,
    });
  });

  it('finds all-time records, earliest wins ties', () => {
    const records = personalRecords([
      s('a', 1, [[5, 60]]),
      s('b', 2, [[3, 80], [8, 50]]),
      s('c', 3, [[3, 80]]),
    ]);
    expect(records).toEqual([
      { kind: 'heaviest', value: 80, reps: 3, workoutId: 'b', localDate: '2026-12-02' },
      { kind: 'one_rep_max', value: 88, reps: undefined, workoutId: 'b', localDate: '2026-12-02' },
      { kind: 'volume', value: 640, reps: undefined, workoutId: 'b', localDate: '2026-12-02' },
    ]);
  });

  it('reports max reps for bodyweight-only exercises', () => {
    expect(personalRecords([s('a', 1, [[10, null]]), s('b', 2, [[12, 0]])])).toEqual([
      { kind: 'reps', value: 12, reps: undefined, workoutId: 'b', localDate: '2026-12-02' },
    ]);
  });

  it('detects records set in a specific workout', () => {
    const history = [s('a', 1, [[5, 60]]), s('b', 2, [[5, 65]]), s('c', 3, [[5, 62]])];
    expect(recordsSetIn('a', history)).toEqual([]); // first session isn't a "record"
    expect(recordsSetIn('b', history).map((r) => r.kind)).toEqual(['heaviest', 'one_rep_max', 'volume']);
    expect(recordsSetIn('c', history)).toEqual([]);
    // Same weight, more reps → heaviest record.
    expect(recordsSetIn('d', [...history, s('d', 4, [[6, 65]])]).map((r) => r.kind)).toEqual(['heaviest', 'one_rep_max', 'volume']);
  });
});
