import {
  CONNECTION_PRAGMAS,
  createRepositories,
  migrate,
  migrations,
  schema,
  seedDatabase,
  startTargetHistory,
  setIdGenerator,
  type Db,
} from '@thrumwell/db';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as Crypto from 'expo-crypto';
import { openDatabaseSync } from 'expo-sqlite';

import { DATABASE_NAME } from './constants';
import type { DatabaseHandle } from './context';
import { getActiveDatabaseName } from './profiles';

export { DATABASE_NAME };

/**
 * Open the local database, apply connection pragmas and pending migrations,
 * seed the bundled food database, and build the repositories. Synchronous:
 * expo-sqlite's sync API lets the first render already read settings (theme)
 * without a loading flash.
 * Throws if the database cannot be opened or migrated.
 */
export function openDatabase(dbName = getActiveDatabaseName()): DatabaseHandle {
  setIdGenerator(() => Crypto.randomUUID());
  const sqlite = openDatabaseSync(dbName);
  for (const pragma of CONNECTION_PRAGMAS) sqlite.execSync(pragma);
  const db: Db = drizzle(sqlite, { schema });
  const { version } = migrate(db, migrations);
  // Versioned: a no-op unless the bundled food list changed.
  seedDatabase(db);
  // A no-op once there is one.
  startTargetHistory(db);
  return {
    db,
    schemaVersion: version,
    dbName,
    close: () => {
      try {
        sqlite.closeSync();
      } catch {
        // Ignore if already closed.
      }
    },
    repositories: createRepositories(db),
  };
}
