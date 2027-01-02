import { describe, expect, it } from '@jest/globals';
import type { Goal, TargetSnapshot } from '@thrumwell/db';
import { dayTypeTargets, type Targets } from '@thrumwell/nutrition-core';

import { dayGoals, periodTarget, targetNotes } from './day-targets';

const targets = (calorieTarget: number) => ({
  calorieTarget, proteinTargetG: 150, carbsTargetG: 200, fatTargetG: 60, fiberTargetG: 28, tdeeKcal: 2300,
});
const goal = { goalType: 'cut', ...targets(2000) } as Goal;
const row = (localDate: string, kcal: number, trainingDays: number[] = []) =>
  ({ localDate, ...targets(kcal), matchWorkoutDays: trainingDays.length > 0, trainingDays }) as unknown as TargetSnapshot;
const plain = { matchWorkoutDays: false, trainingDays: [] };

describe('dayGoals', () => {
  // 2026-12-07 is a Monday.
  const history = [row('2026-12-07', 1800, [1]), row('2026-12-10', 2000)];
  const at = dayGoals(goal, plain, history, '2026-12-12');

  it('uses the targets and workout days of the time', () => {
    const then = dayTypeTargets(targets(1800), 1)!;
    expect(at('2026-12-07')).toMatchObject({ kind: 'workout', goal: { goalType: 'cut', calorieTarget: then.workout.calorieTarget } });
    expect(at('2026-12-09')).toMatchObject({ kind: 'rest', goal: { calorieTarget: then.rest.calorieTarget } });
    expect(at('2026-12-11')).toMatchObject({ kind: null, goal: { calorieTarget: 2000 } });
  });

  it('does not guess before the first record, and follows the current goal from today on', () => {
    expect(at('2026-12-06')).toBeNull();
    expect(dayGoals(goal, plain, [], '2026-12-12')('2026-12-12')?.goal.calorieTarget).toBe(2000);
    expect(dayGoals(goal, plain, [], '2026-12-12')('2026-12-20')?.goal.calorieTarget).toBe(2000);
  });
});

describe('report targets', () => {
  const kcal = (calories: number): Targets => ({ calories, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 });

  it('averages only the days with a target', () => {
    const at = (d: string) => (d === 'a' ? null : kcal(d === 'b' ? 1800 : 2000));
    expect(periodTarget(['a', 'b', 'c'], at)).toEqual({ kcal: 1900, varies: true });
    expect(periodTarget(['c', 'd'], at)).toEqual({ kcal: 2000, varies: false });
    expect(periodTarget(['a'], at)).toBeNull();
  });

  it('explains days that are not compared and a changed target', () => {
    const history = [row('2026-12-08', 1800), row('2026-12-10', 2000)];
    const notes = (from: string, to: string, daysLogged: number, daysWithTarget: number) =>
      targetNotes(history, { from, to, daysLogged, daysWithTarget }, (d) => d);
    expect(notes('2026-12-07', '2026-12-13', 5, 4)).toEqual([
      'Targets are recorded from 2026-12-08, so 1 earlier logged day isn’t compared.',
      'Your daily target went from 1,800 to 2,000 kcal.',
    ]);
    expect(notes('2026-12-09', '2026-12-15', 5, 5)).toEqual(['Your daily target went from 1,800 to 2,000 kcal.']);
    expect(notes('2026-12-10', '2026-12-16', 5, 5)).toEqual([]);
  });
});
