import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createBackup, restoreBackup, wipeUserData } from '../backup.js';
import { goals, targetHistory } from '../schema.js';
import { openMigratedDb } from '../test/memory-db.js';
import { createRepositories } from './index.js';
import { startTargetHistory } from './targets.js';

const at = (d: number, h = 12) => new Date(2026, 11, d, h);
const goal = {
  goalType: 'cut' as const, startWeightKg: 68, targetWeightKg: 62, calorieTarget: 1650, proteinTargetG: 150, carbsTargetG: 140,
  fatTargetG: 54, fiberTargetG: 23, targetsSource: 'custom' as const, bmrKcal: 1380, tdeeKcal: 1898,
};

function onboarded(source: 'custom' | 'suggested' = 'custom') {
  const { db } = openMigratedDb();
  const repos = createRepositories(db);
  repos.profile.completeOnboarding({
    profile: { name: 'Asha', sex: 'female', birthYear: 1994, heightCm: 162, activityLevel: 'light' },
    goal: { ...goal, targetsSource: source },
    weightKg: 68,
    now: at(1),
  });
  return { db, repos };
}
const kcalByDay = (r: ReturnType<typeof onboarded>['repos']) => r.targets.history().map((h) => [h.localDate, h.calorieTarget]);

beforeEach(() => void vi.useFakeTimers({ now: at(5), toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

describe('target history', () => {
  it('starts at onboarding and adds a row only when targets change', () => {
    const { repos } = onboarded();
    expect(repos.targets.history()).toMatchObject([
      { localDate: '2026-12-01', calorieTarget: 1650, tdeeKcal: 1898, matchWorkoutDays: false, trainingDays: [] },
    ]);
    repos.profile.saveGoal({ ...goal, targetWeightKg: 60 }); // not a target of any day
    repos.settings.set('weightUnit', 'lb');
    expect(repos.targets.history()).toHaveLength(1);
    repos.profile.saveGoal({ ...goal, calorieTarget: 1800 });
    expect(kcalByDay(repos)).toEqual([['2026-12-01', 1650], ['2026-12-05', 1800]]);
  });

  it('keeps the last change of a day', () => {
    const { repos } = onboarded();
    repos.profile.saveGoal({ ...goal, calorieTarget: 1800 });
    repos.profile.saveGoal({ ...goal, calorieTarget: 1700 });
    expect(kcalByDay(repos)).toEqual([['2026-12-01', 1650], ['2026-12-05', 1700]]);
  });

  it('records workout-day settings', () => {
    const { repos } = onboarded();
    repos.settings.set('trainingDays', [1, 3]);
    repos.settings.set('matchWorkoutDays', true);
    expect(repos.targets.history().map((h) => [h.localDate, h.matchWorkoutDays, h.trainingDays])).toEqual([
      ['2026-12-01', false, []],
      ['2026-12-05', true, [1, 3]],
    ]);
  });

  it('records the new suggestion after a weigh-in', () => {
    const { repos } = onboarded('suggested');
    repos.body.logWeight({ weightKg: 64, measuredAt: at(5, 7).getTime() });
    expect(kcalByDay(repos)).toEqual([['2026-12-01', 1650], ['2026-12-05', repos.profile.getGoal()!.calorieTarget]]);
  });

  it('starts from the last save for data from before the history, and only once', () => {
    const { db, repos } = onboarded();
    db.delete(targetHistory).run();
    db.update(goals).set({ updatedAt: at(3).getTime() }).run();
    startTargetHistory(db);
    expect(kcalByDay(repos)).toEqual([['2026-12-03', 1650]]);
    db.update(goals).set({ calorieTarget: 9 }).run();
    startTargetHistory(db);
    expect(kcalByDay(repos)).toEqual([['2026-12-03', 1650]]);
  });

  it('does nothing before onboarding', () => {
    const { db } = openMigratedDb();
    startTargetHistory(db);
    createRepositories(db).settings.set('matchWorkoutDays', true);
    expect(db.select().from(targetHistory).all()).toEqual([]);
  });

  it('travels with a backup, and older backups start a new one', () => {
    const { db, repos } = onboarded();
    repos.settings.set('trainingDays', [2]);
    const backup = JSON.parse(JSON.stringify(createBackup(db, { schemaVersion: 4 })));
    const history = repos.targets.history();
    restoreBackup(db, backup, 'replace');
    expect(repos.targets.history()).toEqual(history);

    delete backup.tables.target_history;
    restoreBackup(db, backup, 'replace');
    expect(repos.targets.history()).toMatchObject([{ localDate: '2026-12-05', trainingDays: [2] }]);

    wipeUserData(db);
    expect(repos.targets.history()).toEqual([]);
  });
});
