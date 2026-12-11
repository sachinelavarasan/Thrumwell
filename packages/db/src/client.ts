import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type * as schema from './schema.js';

export type Schema = typeof schema;

/**
 * Any synchronous Drizzle SQLite database built with our schema — expo-sqlite
 * on device, better-sqlite3 in tests. Repositories depend only on this.
 */
export type Db = BaseSQLiteDatabase<'sync', unknown, Schema>;

/** Statements every connection must run before use. */
export const CONNECTION_PRAGMAS = [
  'PRAGMA journal_mode = WAL',
  'PRAGMA foreign_keys = ON',
] as const;
