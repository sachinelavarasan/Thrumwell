import { describe, expect, it } from 'vitest';

import { BACKUP_FORMAT, createBackup, forgetPhotoPaths, parseBackup, photoPaths, previewRestore, restoreBackup, wipeUserData, type Backup } from './backup.js';
import type { Db } from './client.js';
import { csvCell, exportCsv } from './csv.js';
import { appSettings, exercises, foodItems } from './schema.js';
import { seedDatabase, seedExerciseId, seedFoodId } from './seed/seed.js';
import { SEED_FOODS } from './seed/foods.js';
import { createRepositories } from './repositories/index.js';
import { openMigratedDb } from './test/memory-db.js';

const SCHEMA = 99;
const day = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();

function fresh() {
  const { db } = openMigratedDb();
  seedDatabase(db);
  return { db, repos: createRepositories(db) };
}

function onboard(repos: ReturnType<typeof createRepositories>, name = 'Asha') {
  repos.profile.completeOnboarding({
    profile: { name, sex: 'female', birthYear: 1994, heightCm: 162, activityLevel: 'light' },
    goal: {
      goalType: 'cut',
      startWeightKg: 68,
      targetWeightKg: 62,
      calorieTarget: 1650,
      proteinTargetG: 150,
      carbsTargetG: 140,
      fatTargetG: 54,
      fiberTargetG: 23,
      targetsSource: 'suggested',
      bmrKcal: 1380,
      tdeeKcal: 1898,
    },
    weightKg: 68,
    now: new Date(day(1)),
  });
}

const item = (foodItemId: string | null, name: string) => ({
  foodItemId,
  name,
  quantity: 1,
  unit: 'serving',
  grams: 100,
  calories: 200,
  proteinG: 10,
  carbsG: 20,
  fatG: 8,
  fiberG: 2,
  verification: 'user' as const,
});

/** A phone with a bit of everything. */
function populated() {
  const h = fresh();
  const { repos } = h;
  onboard(repos);
  repos.settings.set('weightUnit', 'lb');
  repos.settings.set('healthConnectEnabled', true);
  repos.settings.set('healthLastSyncAt', 123);
  repos.settings.set('lastBackupAt', 456);
  repos.reminders.set('water', { enabled: true, times: ['10:00'] });
  const custom = repos.foods.createCustom({
    name: 'Amma’s sambar',
    servingUnit: 'bowl',
    servingGrams: 250,
    kcalPer100g: 60,
    proteinPer100g: 3,
    carbsPer100g: 8,
    fatPer100g: 2,
    fiberPer100g: 2,
  });
  repos.foods.setFavorite(custom.id, true);
  const seedId = seedFoodId(SEED_FOODS[0]![0]);
  repos.diary.addEntry({ localDate: '2026-12-02', eatenAt: day(2), mealType: 'lunch', source: 'manual', items: [item(custom.id, 'Sambar'), item(seedId, 'Seed')] });
  repos.diary.addEntry({ localDate: '2026-12-03', eatenAt: day(3), mealType: 'dinner', source: 'manual', items: [item(null, 'Dosa')], photoPath: 'file:///x/meal-photos/a.jpg' });
  const press = repos.exercises.createCustom({ name: 'Landmine press', category: 'shoulders' });
  repos.workouts.createStrength({
    startedAt: day(4, 18),
    bodyweightKg: 68,
    exercises: [
      { exerciseId: press.id, sets: [{ reps: 8, weightKg: 20 }] },
      { exerciseId: seedExerciseId('bench_press'), sets: [{ reps: 5, weightKg: 40 }] },
    ],
  });
  repos.body.logWeight({ weightKg: 67.4, measuredAt: day(5, 7) });
  return h;
}

const count = (db: Db, t: typeof foodItems | typeof exercises) => db.select().from(t).all().length;

describe('backup', () => {
  it('exports only user data, never seed rows or device settings', () => {
    const { db } = populated();
    const b = createBackup(db, { schemaVersion: SCHEMA, exportedAt: 1, appVersion: '2.0.0' });
    expect(b).toMatchObject({ format: BACKUP_FORMAT, version: 1, schemaVersion: SCHEMA, exportedAt: 1, appVersion: '2.0.0' });
    expect(b.tables.food_items!.map((r) => r.name)).toEqual(['Amma’s sambar']);
    expect(b.tables.exercises!.map((r) => r.name)).toEqual(['Landmine press']);
    expect(b.tables.food_logs).toHaveLength(2);
    expect(b.tables.food_log_items).toHaveLength(3);
    expect(b.tables.workout_sets).toHaveLength(2);
    expect(b.tables.bodyweight_entries).toHaveLength(2);
    const keys = b.tables.app_settings!.map((r) => r.key);
    expect(keys).toContain('weightUnit');
    expect(keys.some((k) => String(k).startsWith('__'))).toBe(false);
    expect(keys).not.toContain('healthConnectEnabled');
    expect(keys).not.toContain('healthLastSyncAt');
    expect(keys).not.toContain('lastBackupAt');
  });

  it('round-trips through JSON into a new phone', () => {
    const src = populated();
    const json = JSON.stringify(createBackup(src.db, { schemaVersion: SCHEMA }));

    const dst = fresh();
    const parsed = parseBackup(json, SCHEMA);
    if (!parsed.ok) throw new Error(parsed.message);
    const preview = previewRestore(dst.db, parsed.backup);
    expect(preview).toMatchObject({ profileName: 'Asha', firstDate: '2026-12-01', lastDate: '2026-12-05', keepsDeviceProfile: false });
    expect(preview.tables.find((t) => t.table === 'food_logs')).toEqual({ table: 'food_logs', total: 2, incoming: 2 });

    const r = restoreBackup(dst.db, parsed.backup, 'merge');
    expect(r.failed).toBe(0);
    expect(r.kept).toBe(0);
    expect(dst.repos.profile.isOnboarded()).toBe(true);
    expect(dst.repos.profile.get()?.name).toBe('Asha');
    expect(dst.repos.settings.get('weightUnit')).toBe('lb');
    expect(dst.repos.settings.get('healthConnectEnabled')).toBe(false);
    expect(dst.repos.reminders.getAll().water).toEqual({ enabled: true, times: ['10:00'] });
    expect(dst.repos.diary.day('2026-12-02').totals.calories).toBe(400);
    expect(dst.repos.foods.isFavorite(src.repos.foods.customFoods()[0]!.id)).toBe(true);
    expect(dst.repos.workouts.byDate('2026-12-04')).toHaveLength(1);
    expect(dst.repos.body.latest()?.weightKg).toBe(67.4);
    // Seed data untouched and not duplicated.
    expect(count(dst.db, foodItems)).toBe(count(src.db, foodItems));
    expect(count(dst.db, exercises)).toBe(count(src.db, exercises));
  });

  it('merging never overwrites: existing records and this phone’s profile are kept', () => {
    const { db, repos } = populated();
    const backup = createBackup(db, { schemaVersion: SCHEMA });
    // Edit a record after the backup, then restore the older copy.
    const dinnerItem = repos.diary.day('2026-12-03').meals.flatMap((m) => m.logs.flatMap((l) => l.items))[0]!;
    repos.diary.updateItemQuantity(dinnerItem.id, 2, 'serving');
    repos.profile.save({ name: 'Asha R', sex: 'female', birthYear: 1994, heightCm: 162, activityLevel: 'light' });

    expect(previewRestore(db, backup).tables.every((t) => t.incoming === 0)).toBe(true);
    const r = restoreBackup(db, backup, 'merge');
    expect(r.added).toBe(0);
    expect(r.failed).toBe(0);
    expect(repos.diary.day('2026-12-03').totals.calories).toBe(400);
    expect(repos.profile.get()?.name).toBe('Asha R');
  });

  it('merges another phone’s history into an onboarded phone without touching its profile', () => {
    const src = populated();
    const backup = createBackup(src.db, { schemaVersion: SCHEMA });
    const dst = fresh();
    onboard(dst.repos, 'Ravi');
    dst.repos.settings.set('weightUnit', 'kg');

    const preview = previewRestore(dst.db, backup);
    expect(preview.keepsDeviceProfile).toBe(true);
    expect(preview.tables.find((t) => t.table === 'profiles')?.incoming).toBe(0);
    const r = restoreBackup(dst.db, backup, 'merge');
    expect(r.failed).toBe(0);
    expect(dst.repos.profile.get()?.name).toBe('Ravi');
    expect(dst.repos.settings.get('weightUnit')).toBe('kg');
    expect(dst.repos.diary.day('2026-12-02').totals.calories).toBe(400);
  });

  it('replace wipes this phone’s data first, then restores the backup', () => {
    const src = populated();
    const backup = createBackup(src.db, { schemaVersion: SCHEMA });
    const dst = fresh();
    onboard(dst.repos, 'Ravi');
    dst.repos.diary.addEntry({ localDate: '2026-12-09', eatenAt: day(9), mealType: 'lunch', source: 'manual', items: [item(null, 'Biryani')] });

    restoreBackup(dst.db, backup, 'replace');
    expect(dst.repos.profile.get()?.name).toBe('Asha');
    expect(dst.repos.diary.day('2026-12-09').totals.calories).toBe(0);
    expect(dst.repos.diary.day('2026-12-02').totals.calories).toBe(400);
  });

  it('wipes user data but keeps seed data and seed versions', () => {
    const { db, repos } = populated();
    const seedFoods = count(db, foodItems) - 1;
    wipeUserData(db);
    expect(repos.profile.isOnboarded()).toBe(false);
    expect(repos.foods.customFoods()).toEqual([]);
    expect(count(db, foodItems)).toBe(seedFoods);
    expect(repos.workouts.recent(10)).toEqual([]);
    expect(repos.settings.get('healthConnectEnabled')).toBe(false);
    expect(repos.reminders.getAll().water.enabled).toBe(false);
    expect(db.select().from(appSettings).all().some((r) => r.key.startsWith('__'))).toBe(true);
    // Seeding again is a no-op (versions survived).
    seedDatabase(db);
    expect(count(db, foodItems)).toBe(seedFoods);
  });

  it('counts rows it cannot insert instead of failing the whole restore', () => {
    const dst = fresh();
    const backup: Backup = {
      format: BACKUP_FORMAT,
      version: 1,
      schemaVersion: SCHEMA,
      exportedAt: 1,
      tables: {
        food_favorites: [{ id: 'fav-1', foodItemId: 'nope', createdAt: 1 }],
        bodyweight_entries: [{ id: 'w1', measuredAt: day(5), localDate: '2026-12-05', weightKg: 70, source: 'manual', createdAt: 1, updatedAt: 1, extra: 'ignored' }],
      },
    };
    const r = restoreBackup(dst.db, backup, 'merge');
    expect(r).toMatchObject({ added: 1, failed: 1 });
    expect(dst.repos.body.latest()?.weightKg).toBe(70);
  });

  it('validates files before anything is touched', () => {
    expect(parseBackup('not json', SCHEMA)).toMatchObject({ ok: false, error: 'not_json' });
    expect(parseBackup({ hello: 1 }, SCHEMA)).toMatchObject({ ok: false, error: 'not_backup' });
    expect(parseBackup({ format: BACKUP_FORMAT, version: 1, schemaVersion: SCHEMA + 1, exportedAt: 1, tables: {} }, SCHEMA)).toMatchObject({
      ok: false,
      error: 'newer_version',
    });
    expect(parseBackup({ format: BACKUP_FORMAT, version: 2, schemaVersion: 1, exportedAt: 1, tables: {} }, SCHEMA)).toMatchObject({ ok: false, error: 'newer_version' });
    expect(parseBackup({ format: BACKUP_FORMAT, version: 1, schemaVersion: 1, exportedAt: 1, tables: { food_logs: 'x' } }, SCHEMA)).toMatchObject({
      ok: false,
      error: 'invalid',
    });
    const ok = parseBackup({ format: BACKUP_FORMAT, version: 1, schemaVersion: 1, exportedAt: 1, tables: { mystery: [], food_logs: [] } }, SCHEMA);
    expect(ok.ok && Object.keys(ok.backup.tables)).toEqual(['food_logs']);
  });

  it('lists photo references and forgets missing ones', () => {
    const { db, repos } = populated();
    expect(photoPaths(db)).toEqual(['file:///x/meal-photos/a.jpg']);
    expect(forgetPhotoPaths(db, ['file:///x/meal-photos/a.jpg'])).toBe(1);
    expect(photoPaths(db)).toEqual([]);
    expect(repos.diary.day('2026-12-03').itemCount).toBe(1);
  });

  it('exports CSV files for spreadsheets', () => {
    const { db } = populated();
    const [food, sets, weight] = exportCsv(db);
    expect(food).toMatchObject({ name: 'food-diary.csv', rows: 3 });
    expect(food!.csv.split('\r\n')[0]).toBe('date,time,meal,food,quantity,unit,grams,kcal,protein_g,carbs_g,fat_g,fiber_g,source');
    expect(food!.csv).toContain('2026-12-02,2026-12-02 12:00,lunch,Sambar,1,serving,100,200,10,20,8,2,manual');
    expect(sets).toMatchObject({ name: 'workouts.csv', rows: 2 });
    expect(sets!.csv).toContain('Landmine press,1,8,20');
    expect(weight).toMatchObject({ name: 'weight.csv', rows: 2 });
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell('=HYPERLINK(1)')).toBe("'=HYPERLINK(1)");
    expect(csvCell(-5)).toBe('-5');
  });
});
