import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Colors } from '@/theme/tokens';

import { openDatabase } from './client';
import { DatabaseContext, type DatabaseHandle } from './context';

export { useDatabase, useRepositories } from './context';

type OpenState = { ok: true; handle: DatabaseHandle } | { ok: false; error: Error };

function tryOpen(dbName?: string): OpenState {
  try {
    return { ok: true, handle: openDatabase(dbName) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e : new Error(String(e)) };
  }
}

/**
 * Opens + migrates SQLite once and provides it to the tree. Renders a plain
 * failure screen (no theme — the theme itself is stored in this database) if
 * the database cannot be opened, rather than crashing. Fonts may not be loaded yet, so it uses system text.
 *
 * Opens `dbName` once per mount: callers switch databases by remounting
 * (`key` = account id), which closes the old connection on unmount.
 */
export function DatabaseProvider({ dbName, children }: { dbName?: string; children: ReactNode }) {
  const [state] = useState<OpenState>(() => tryOpen(dbName));

  useEffect(() => {
    return () => {
      if (state.ok) state.handle.close?.();
    };
  }, [state]);

  // The app normally hides the splash after the onboarding gate resolves;
  // on failure that never happens, so reveal the error screen here.
  useEffect(() => {
    if (!state.ok) void SplashScreen.hideAsync();
  }, [state.ok]);

  if (!state.ok) {
    return (
      <View style={styles.fail}>
        <Text style={styles.title}>Thrumwell couldn&apos;t open its database</Text>
        <Text style={styles.body}>{state.error.message}</Text>
        <Text style={styles.body}>
          Your data has not been changed. Restart the app; if this keeps happening, update to the latest version.
        </Text>
      </View>
    );
  }
  return <DatabaseContext value={state.handle}>{children}</DatabaseContext>;
}

const styles = StyleSheet.create({
  // Plain RN text defaults to black: set the dark palette explicitly.
  fail: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: Colors.background },
  title: { fontSize: 20, fontWeight: '700', color: Colors.text },
  body: { fontSize: 15, lineHeight: 21, color: Colors.textSecondary },
});
