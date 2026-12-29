/**
 * Deferred closing of account databases.
 *
 * React can run an effect's cleanup and then its setup again without
 * remounting (Fast Refresh on every save in development, Strict Mode). If the
 * provider closed SQLite in that cleanup it would keep handing out the closed
 * connection ("Access to closed resource"). So a cleanup only *schedules* the
 * close; a setup that follows straight away cancels it. A real unmount (account
 * switch, lock, delete) closes on the next tick — or at once via
 * `closeDatabaseNow` when the files are about to be deleted.
 *
 * Keyed by connection, not by name: an account remounted quickly (lock →
 * unlock) opens a new connection, and must not keep the old one alive.
 */

interface Pending {
  timer: ReturnType<typeof setTimeout>;
  dbName: string;
  close: () => void;
}

const pending = new Map<object, Pending>();

/** The provider is using this connection (again): don't close it. */
export function keepDatabaseOpen(connection: object): void {
  const p = pending.get(connection);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(connection);
}

/** Close after the current commit unless `keepDatabaseOpen` is called for it first. */
export function closeDatabaseSoon(connection: object, dbName: string, close: () => void): void {
  keepDatabaseOpen(connection);
  const timer = setTimeout(() => {
    pending.delete(connection);
    close();
  }, 0);
  pending.set(connection, { timer, dbName, close });
}

/** Run any scheduled close of this database now (before deleting its files). */
export function closeDatabaseNow(dbName: string): void {
  for (const [connection, p] of [...pending]) {
    if (p.dbName !== dbName) continue;
    clearTimeout(p.timer);
    pending.delete(connection);
    p.close();
  }
}
