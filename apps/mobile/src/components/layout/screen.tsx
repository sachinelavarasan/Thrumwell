import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { router } from 'expo-router';

import { useTabBarInset } from '@/components/layout/glass-tab-bar';
import { IconButton } from '@/components/ui/icon-button';
import { AppText } from '@/components/ui/text';
import { useOnboarded } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Space } from '@/theme/tokens';

/**
 * Page wrapper: theme background, safe-area top, centered max-width column.
 * `scroll` (default) wraps content in a ScrollView with keyboard handling.
 */
export function ScreenContainer({
  children,
  scroll = true,
  edges = ['top'],
  scrollEnabled = true,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Pause scrolling, e.g. while a child handles its own vertical drag. */
  scrollEnabled?: boolean;
  edges?: Edge[];
}) {
  const { colors } = useTheme();
  // Tab screens scroll their last item clear of the floating glass tab bar.
  const tabInset = useTabBarInset();
  const body = <View style={[styles.column, !scroll && tabInset ? { paddingBottom: tabInset } : null]}>{children}</View>;
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.background }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.scroll, tabInset ? { paddingBottom: tabInset + Space.lg } : null]}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="automatic">
          {body}
        </ScrollView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

/**
 * Back, or — when the screen is the first one (a deep link, or Android
 * reopening the app on it) — to the start: Home once set up, otherwise the
 * setup. Home is protected until setup is done, so sending a new account
 * there would be silently ignored and leave the user stuck.
 */
function goBack(onboarded: boolean) {
  if (router.canGoBack()) router.back();
  else router.replace(onboarded ? '/' : '/onboarding');
}

/** Page title block with optional subtitle and trailing actions. */
export function ScreenHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        {subtitle ? <AppText variant="label">{subtitle}</AppText> : null}
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
      </View>
      {right}
    </View>
  );
}

/** Header for pushed screens: back button + title + optional trailing action. */
export function StackHeader({ title, right }: { title: string; right?: ReactNode }) {
  const onboarded = useOnboarded().data !== false;
  return (
    <View style={styles.stackHeader}>
      <IconButton icon="arrow-left" label="Back" onPress={() => goBack(onboarded)} />
      <AppText variant="h2" accessibilityRole="header" style={styles.headerText} numberOfLines={1}>
        {title}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  stackHeader: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, marginLeft: -Space.md },
  root: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: Space.huge },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Space.xl,
    paddingTop: Space.sm,
    gap: Space.xxxl,
  },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.md, paddingTop: Space.md },
  headerText: { flex: 1, gap: Space.xs },
});
