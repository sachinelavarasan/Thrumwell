import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { CONNECTION_PRAGMAS, type Db } from '../client.js';
import { migrate } from '../migrator.js';
import { migrations } from '../migrations.js';
import * as schema from '../schema.js';

/** Fresh in-memory database with connection pragmas applied (not migrated). */
export function openMemoryDb(): { db: Db; raw: Database.Database } {
  const raw = new Database(':memory:');
  for (const p of CONNECTION_PRAGMAS) raw.exec(p);
  const db: Db = drizzle(raw, { schema });
  return { db, raw };
}

export function openMigratedDb() {
  const handle = openMemoryDb();
  migrate(handle.db, migrations);
  return handle;
}
