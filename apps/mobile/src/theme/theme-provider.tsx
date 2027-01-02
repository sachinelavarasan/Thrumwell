import { StatusBar } from 'expo-status-bar';
import { createContext, use, type ReactNode } from 'react';
import type { ViewStyle } from 'react-native';

import { Card, Colors, Ink, type Palette } from './tokens';

interface ThemeValue {
  /** Surfaces, and fills such as bars, rings and dots. */
  colors: Palette;
  /** The same tokens for text and icons. */
  ink: Palette;
  /** What lifts a card off the page. */
  card: ViewStyle;
}

const THEME: ThemeValue = { colors: Colors, ink: Ink, card: Card };
const ThemeContext = createContext<ThemeValue | null>(null);

/** The app has a single light theme; the provider keeps `useTheme()` as the one way to read colours. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeContext value={THEME}>
      <StatusBar style="dark" />
      {children}
    </ThemeContext>
  );
}

export function useTheme(): ThemeValue {
  const ctx = use(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
