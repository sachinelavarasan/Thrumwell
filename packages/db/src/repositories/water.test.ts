import { describe, expect, it } from 'vitest';
import { createBackup, restoreBackup, wipeUserData } from '../backup.js';
import { migrate } from '../migrator.js';
import { migrations } from '../migrations.js';
import { openMemoryDb, openMigratedDb } from '../test/memory-db.js';
import { createRepositories } from './index.js';

const D = '2026-12-29';
const drink = (amountMl: number, localDate = D) => ({ localDate, amountMl, loggedAt: 1 });

describe('water repository', () => {
  it('sums a day and undoes only the last drink of that day', () => {
    const { water } = createRepositories(openMigratedDb().db);
    expect(water.dayTotalMl(D)).toBe(0);
    water.add(drink(250));
    water.add(drink(500));
    water.add(drink(250, '2026-12-28'));
    expect(water.dayTotalMl(D)).toBe(750);
    water.removeLast(D);
    expect(water.dayTotalMl(D)).toBe(250);
    water.removeLast(D);
    water.removeLast(D);
    expect(water.dayTotalMl(D)).toBe(0);
    expect(water.dayTotalMl('2026-12-28')).toBe(250);
  });

  it('rejects amounts that are not positive whole ml', () => {
    const { water } = createRepositories(openMigratedDb().db);
    for (const bad of [0, -250, 0.5, Number.NaN]) expect(() => water.add(drink(bad))).toThrow(/positive/);
  });

  it('is backed up, wiped and restored', () => {
    const { db } = openMigratedDb();
    const { water } = createRepositories(db);
    water.add(drink(250));
    const backup = createBackup(db, { schemaVersion: 2 });
    wipeUserData(db);
    expect(water.dayTotalMl(D)).toBe(0);
    expect(restoreBackup(db, backup, 'merge')).toMatchObject({ added: 1, failed: 0 });
    expect(water.dayTotalMl(D)).toBe(250);
  });

  it('upgrades a version 1 database without touching its data', () => {
    const { db } = openMemoryDb();
    migrate(db, migrations.slice(0, 1));
    createRepositories(db).settings.set('weightUnit', 'lb');
    expect(migrate(db, migrations.slice(0, 2)).applied).toEqual([migrations[1]!.tag]);
    const repos = createRepositories(db);
    expect(repos.settings.get('weightUnit')).toBe('lb');
    repos.water.add(drink(250));
    expect(repos.water.dayTotalMl(D)).toBe(250);
  });
});

describe('logging streak', () => {
  const setup = (...dates: string[]) => {
    const { diary } = createRepositories(openMigratedDb().db);
    const item = { name: 'Idli', quantity: 1, unit: 'piece', grams: 40, calories: 53, proteinG: 2, carbsG: 10, fatG: 0, fiberG: 1, verification: 'user' as const };
    for (const localDate of dates) diary.addEntry({ localDate, eatenAt: 1, mealType: 'lunch', source: 'manual', items: [item] });
    return diary;
  };

  it('counts days, not meals, across month and year ends', () => {
    const diary = setup('2025-12-30', '2025-12-31', '2025-12-31', '2026-01-01');
    expect(diary.loggingStreak('2026-01-01')).toEqual({ days: 3, loggedToday: true });
  });

  it('survives an empty today but not a missed day', () => {
    expect(setup('2026-12-27', '2026-12-28').loggingStreak(D)).toEqual({ days: 2, loggedToday: false });
    expect(setup('2026-12-26', '2026-12-27').loggingStreak(D)).toEqual({ days: 0, loggedToday: false });
    expect(setup('2026-12-26', '2026-12-28', D).loggingStreak(D)).toEqual({ days: 2, loggedToday: true });
  });

  it('ignores food planned for later days', () => {
    expect(setup(D, '2026-12-30').loggingStreak(D)).toEqual({ days: 1, loggedToday: true });
    expect(setup().loggingStreak(D)).toEqual({ days: 0, loggedToday: false });
  });
});
