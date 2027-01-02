import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { appliedMigrations, migrate } from './migrator.js';
import { migrations } from './migrations.js';
import { openMemoryDb, openMigratedDb } from './test/memory-db.js';

const EXPECTED_TABLES = [
  'activity_logs', 'ai_analysis_history', 'app_settings', 'body_measurements',
  'bodyweight_entries', 'daily_summaries', 'exercises', 'food_categories',
  'food_favorites', 'food_items', 'food_log_items', 'food_logs', 'food_products',
  'goals', 'health_sync_records', 'meal_templates', 'profiles', 'reminders',
  'target_history', 'water_logs', 'workout_routes', 'workout_routines', 'workout_sets', 'workouts',
];

describe('migrate', () => {
  it('creates every table on a fresh database', () => {
    const { db } = openMemoryDb();
    const result = migrate(db, migrations);
    expect(result.applied).toEqual(migrations.map((m) => m.tag));
    expect(result.version).toBe(migrations.length);

    const tables = db
      .all<{ name: string }>(
        sql.raw(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name <> '__migrations' ORDER BY name",
        ),
      )
      .map((r) => r.name);
    expect(tables).toEqual(EXPECTED_TABLES);
  });

  it('is idempotent', () => {
    const { db } = openMigratedDb();
    const again = migrate(db, migrations);
    expect(again.applied).toEqual([]);
    expect(again.version).toBe(migrations.length);
  });

  it('leaves foreign keys enforced afterwards', () => {
    const { raw } = openMigratedDb();
    expect(raw.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('refuses to run against a database from a newer app version', () => {
    const { db } = openMigratedDb();
    db.run(sql`INSERT INTO __migrations (tag, applied_at) VALUES ('9999_future', 0)`);
    expect(() => migrate(db, migrations)).toThrow(/Refusing to downgrade/);
  });

  it('rolls back a failing migration and keeps the previous version', () => {
    const { db } = openMigratedDb();
    const broken = [
      ...migrations,
      { tag: '9000_broken', statements: ['CREATE TABLE t_ok (x INTEGER)', 'NOT VALID SQL'] },
    ];
    expect(() => migrate(db, broken)).toThrow();
    expect(appliedMigrations(db)).toEqual(migrations.map((m) => m.tag));
    const t = db.all(sql.raw("SELECT name FROM sqlite_master WHERE name = 't_ok'"));
    expect(t).toEqual([]);
  });
});
