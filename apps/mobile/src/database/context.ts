import type { Db, Repositories } from '@thrumwell/db';
import { createContext, use } from 'react';

export interface DatabaseHandle {
  db: Db;
  repositories: Repositories;
  schemaVersion: number;
  dbName?: string;
  close?: () => void;
}

/**
 * Kept free of native imports so UI tests can provide a better-sqlite3
 * handle (see test/render.tsx) while the app provides expo-sqlite.
 */
export const DatabaseContext = createContext<DatabaseHandle | null>(null);

export function useDatabase(): DatabaseHandle {
  const ctx = use(DatabaseContext);
  if (!ctx) throw new Error('useDatabase must be used within <DatabaseProvider>');
  return ctx;
}

export function useRepositories(): Repositories {
  return useDatabase().repositories;
}
