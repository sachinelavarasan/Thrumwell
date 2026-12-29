import { describe, expect, it } from 'vitest';
import { appSettings } from '../schema.js';
import { openMigratedDb } from '../test/memory-db.js';
import { DEFAULT_SETTINGS, createSettingsRepository } from './settings.js';

describe('settings repository', () => {
  it('returns defaults when nothing is stored', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    expect(repo.getAll()).toEqual(DEFAULT_SETTINGS);
    expect(repo.get('theme')).toBe('system');
  });

  it('persists and overwrites values', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    repo.set('theme', 'dark');
    repo.set('theme', 'light');
    repo.set('weightUnit', 'lb');
    repo.set('foodUnit', 'oz');
    expect(repo.get('theme')).toBe('light');
    expect(repo.getAll()).toMatchObject({ theme: 'light', weightUnit: 'lb', heightUnit: 'cm', foodUnit: 'oz' });
  });

  it('keeps a steps goal only when 0 (no goal) or a sensible whole number', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    expect(repo.get('dailyStepsGoal')).toBe(0);
    repo.set('dailyStepsGoal', 8000);
    expect(repo.get('dailyStepsGoal')).toBe(8000);
    repo.set('dailyStepsGoal', 0);
    expect(repo.get('dailyStepsGoal')).toBe(0);
    for (const bad of [500, 8000.5, 200000, -1]) expect(() => repo.set('dailyStepsGoal', bad)).toThrow(/Invalid value/);
  });

  it('keeps a water goal only when 0 (no goal) or a sensible whole number of ml', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    expect(repo.get('dailyWaterGoalMl')).toBe(0);
    repo.set('dailyWaterGoalMl', 2500);
    expect(repo.get('dailyWaterGoalMl')).toBe(2500);
    for (const bad of [100, 2500.5, 20000, -1]) expect(() => repo.set('dailyWaterGoalMl', bad)).toThrow(/Invalid value/);
  });

  it('keeps distance and active-energy goals only when 0 or sensible', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    expect([repo.get('dailyDistanceGoalKm'), repo.get('dailyActiveKcalGoal')]).toEqual([0, 0]);
    repo.set('dailyDistanceGoalKm', 7.5);
    repo.set('dailyActiveKcalGoal', 500);
    expect([repo.get('dailyDistanceGoalKm'), repo.get('dailyActiveKcalGoal')]).toEqual([7.5, 500]);
    for (const bad of [0.1, 500, -1, NaN]) expect(() => repo.set('dailyDistanceGoalKm', bad)).toThrow(/Invalid value/);
    for (const bad of [10, 450.5, 9000, -1]) expect(() => repo.set('dailyActiveKcalGoal', bad)).toThrow(/Invalid value/);
  });

  it('keeps training days as distinct, ordered weekdays', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    expect(repo.get('trainingDays')).toEqual([]);
    repo.set('trainingDays', [1, 3, 6]);
    expect(repo.get('trainingDays')).toEqual([1, 3, 6]);
    for (const bad of [[7], [1, 1], [3, 1], [1.5]]) expect(() => repo.set('trainingDays', bad)).toThrow(/Invalid value/);
  });

  it('rejects invalid values', () => {
    const repo = createSettingsRepository(openMigratedDb().db);
    // @ts-expect-error — not a ThemePreference
    expect(() => repo.set('theme', 'neon')).toThrow(/Invalid value/);
    expect(() => repo.set('defaultBodyweightKg', -5)).toThrow(/Invalid value/);
    // @ts-expect-error — not a food unit
    expect(() => repo.set('foodUnit', 'lb')).toThrow(/Invalid value/);
  });

  it('falls back to the default for corrupt stored JSON', () => {
    const { db } = openMigratedDb();
    db.insert(appSettings).values({ key: 'theme', value: '{not json' }).run();
    db.insert(appSettings).values({ key: 'weightUnit', value: '"stone"' }).run();
    const repo = createSettingsRepository(db);
    expect(repo.get('theme')).toBe('system');
    expect(repo.get('weightUnit')).toBe('kg');
  });
});
