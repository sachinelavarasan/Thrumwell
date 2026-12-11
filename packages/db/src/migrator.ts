import { sql } from 'drizzle-orm';
import type { Db } from './client.js';

export interface Migration {
  tag: string;
  statements: readonly string[];
}

export interface MigrationResult {
  /** Tags applied by this call, in order. */
  applied: string[];
  /** Schema version after migrating = number of applied migrations. */
  version: number;
}

const ensureTable = (db: Db) =>
  db.run(
    sql.raw(
      'CREATE TABLE IF NOT EXISTS __migrations (tag TEXT PRIMARY KEY NOT NULL, applied_at INTEGER NOT NULL)',
    ),
  );

export function appliedMigrations(db: Db): string[] {
  ensureTable(db);
  return db
    .all<{ tag: string }>(sql.raw('SELECT tag FROM __migrations ORDER BY tag'))
    .map((r) => r.tag);
}

/**
 * Apply pending migrations in order. Each runs in its own transaction with
 * foreign keys suspended (SQLite's documented procedure for schema changes,
 * needed when drizzle-kit rebuilds a table) and verified before commit.
 * Throws — leaving the database at the last good version — on any failure.
 */
export function migrate(db: Db, migrations: readonly Migration[]): MigrationResult {
  const done = new Set(appliedMigrations(db));
  const known = new Set(migrations.map((m) => m.tag));
  for (const tag of done) {
    if (!known.has(tag)) {
      throw new Error(
        `Database has migration "${tag}" this app version does not know. Refusing to downgrade.`,
      );
    }
  }

  const applied: string[] = [];
  for (const m of migrations) {
    if (done.has(m.tag)) continue;
    db.run(sql.raw('PRAGMA foreign_keys = OFF'));
    db.run(sql.raw('BEGIN'));
    try {
      for (const stmt of m.statements) db.run(sql.raw(stmt));
      const violations = db.all(sql.raw('PRAGMA foreign_key_check'));
      if (violations.length > 0) {
        throw new Error(`Migration ${m.tag} left ${violations.length} foreign-key violation(s)`);
      }
      db.run(
        sql`INSERT INTO __migrations (tag, applied_at) VALUES (${m.tag}, ${Date.now()})`,
      );
      db.run(sql.raw('COMMIT'));
    } catch (err) {
      db.run(sql.raw('ROLLBACK'));
      throw err;
    } finally {
      db.run(sql.raw('PRAGMA foreign_keys = ON'));
    }
    applied.push(m.tag);
  }
  return { applied, version: done.size + applied.length };
}
