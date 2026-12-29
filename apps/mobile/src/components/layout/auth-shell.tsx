import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Leaf } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

/** Narrower than the app's pages: these screens are one short column. */
const MAX_WIDTH = 480;

/** Short phones (or split screen): drop decoration so the controls fit without scrolling. */
export function useCompactHeight(): boolean {
  return useWindowDimensions().height < 720;
}

/** Page frame shared by the welcome, account and lock screens. Needs no database or router. */
export function AuthShell({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const compact = useCompactHeight();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.content, compact && styles.compact]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** An account's initial on a leaf. */
export function AccountLeaf({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <Leaf size={size} color="accentMuted">
      <AppText variant={size > 56 ? 'h1' : 'bodyStrong'} color="accent" maxFontSizeMultiplier={1.2}>
        {name.trim().charAt(0).toUpperCase() || 'P'}
      </AppText>
    </Leaf>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: {
    flexGrow: 1,
    padding: Space.xxl,
    gap: Space.xxxl,
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
  },
  compact: { paddingVertical: Space.md, gap: Space.lg },
});
