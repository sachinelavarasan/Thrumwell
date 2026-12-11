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
