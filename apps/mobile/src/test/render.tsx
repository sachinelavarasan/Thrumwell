/**
 * UI test harness: real providers over a real (in-memory) SQLite database,
 * same schema, migrations and repositories as the app — only the driver
 * differs (better-sqlite3 instead of expo-sqlite).
 */
import { CONNECTION_PRAGMAS, createRepositories, migrate, migrations, schema, seedDatabase, type Db } from '@thrumwell/db';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import type { ReactNode } from 'react';

import { ToastHost } from '@/components/ui/toast';
import { DatabaseContext, type DatabaseHandle } from '@/database/context';
import { ThemeProvider } from '@/theme/theme-provider';

export function createTestDatabase(): DatabaseHandle {
  const raw = new Database(':memory:');
  for (const p of CONNECTION_PRAGMAS) raw.exec(p);
  const db: Db = drizzle(raw, { schema });
  const { version } = migrate(db, migrations);
  seedDatabase(db);
  return { db, schemaVersion: version, repositories: createRepositories(db) };
}

/** Wrapper component for render()/renderRouter(): DB → theme → query. */
export function createWrapper(handle: DatabaseHandle = createTestDatabase()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { networkMode: 'always', retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { networkMode: 'always', retry: false, gcTime: Infinity },
    },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <DatabaseContext value={handle}>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
          <ToastHost />
        </ThemeProvider>
      </DatabaseContext>
    );
  }
  return { Wrapper, handle, queryClient };
}
