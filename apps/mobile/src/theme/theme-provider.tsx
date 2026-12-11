import { createContext, use, useMemo, type ReactNode } from 'react';

import { Colors, type Palette } from './tokens';

interface ThemeValue {
  colors: Palette;
  scheme: 'dark';
}

const ThemeContext = createContext<ThemeValue | null>(null);

/** The app has a single dark theme; the provider keeps `useTheme()` as the one way to read colors. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const value = useMemo<ThemeValue>(() => ({ colors: Colors, scheme: 'dark' }), []);
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeValue {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
