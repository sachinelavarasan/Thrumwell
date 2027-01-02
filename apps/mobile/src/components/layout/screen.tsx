import { useEffect, useRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { useScrollToTop } from 'expo-router';

import { IconButton } from '@/components/ui/icon-button';
import { AppText } from '@/components/ui/text';
import { useOnboarded } from '@/features/profile/queries';
import { goBackOr } from '@/lib/navigation';
import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Space, TouchTarget } from '@/theme/tokens';

import { RippleScreen } from './ripple';

/**
 * Page wrapper: theme background, safe-area top, centered max-width column.
 * `scroll` (default) wraps content in a ScrollView with keyboard handling.
 */
export function ScreenContainer({
  children,
  scroll = true,
  edges = ['top'],
  scrollEnabled = true,
  page,
  footer,
  ripple = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** Pause scrolling, e.g. while a child handles its own vertical drag. */
  scrollEnabled?: boolean;
  edges?: Edge[];
  /** The section on screen, for a screen that switches between several: a new one starts at the top. */
  page?: string;
  /** Stays on the bottom edge while the page scrolls. Pads itself clear of the system bar. */
  footer?: ReactNode;
  /** Opens as a circle from the tap. Its route needs `RIPPLE_ROUTE`. */
  ripple?: boolean;
}) {
  const { colors } = useTheme();
  // Tapping the current tab again returns to the top.
  const scroller = useRef<ScrollView>(null);
  useScrollToTop(scroller);
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    scroller.current?.scrollTo({ y: 0, animated: false });
  }, [page]);
  const body = <View style={styles.column}>{children}</View>;
  const content = (
    <>
      {scroll ? (
        <ScrollView
          ref={scroller}
          contentContainerStyle={styles.scroll}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="automatic">
          {body}
        </ScrollView>
      ) : (
        body
      )}
      {footer}
    </>
  );
  if (ripple) return <RippleScreen>{content}</RippleScreen>;
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.background }]}>
      {content}
    </SafeAreaView>
  );
}

/**
 * Back, or — when the screen is the first one (a deep link, or Android
 * reopening the app on it) — to the start: Home once set up, otherwise the
 * setup. Home is protected until setup is done, so sending a new account
 * there would be silently ignored and leave the user stuck.
 */
const goBack = (onboarded: boolean) => goBackOr(onboarded ? '/' : '/onboarding');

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
  // As tall with a button as without, so the title stays put when switching tabs.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingTop: Space.md,
    minHeight: TouchTarget + Space.md,
  },
  headerText: { flex: 1, gap: Space.xs },
});
