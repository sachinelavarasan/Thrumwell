/** Jest stand-in for expo-sqlite: tests use better-sqlite3; only the directory constant is read. */
export const defaultDatabaseDirectory = 'file:///data/SQLite';
export function openDatabaseSync(): never {
  throw new Error('expo-sqlite is not available in tests; use createTestDatabase()');
}
