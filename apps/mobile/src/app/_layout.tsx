// Background GPS task for live tracking: must be defined at module top level.
import '@/features/tracking/task';
import { DefaultTheme, Stack, ThemeProvider as NavThemeProvider, router } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AccountPicker } from '@/components/layout/account-picker';
import { AppErrorScreen } from '@/components/layout/app-error';
import { appReady, holdSplash, Launch } from '@/components/layout/launch';
import { LockScreen } from '@/components/layout/lock-screen';
import { RIPPLE_ROUTE, trackTouch } from '@/components/layout/ripple';
import { ToastHost } from '@/components/ui/toast';
import { isRecoveredName } from '@/database/profiles';
import { ProfilesProvider, useProfiles } from '@/database/profiles-context';
import { DatabaseProvider } from '@/database/provider';
import { AppTasks } from '@/features/background/app-tasks';
import { useOnboarded, useProfile } from '@/features/profile/queries';
import { LiveTrackingProvider } from '@/features/tracking/live-tracking';
import { QueryProvider } from '@/query/client';
import { dropOldLink, takeHeldLink } from '@/services/held-link';
import { startConnectivityMonitor } from '@/services/network/connectivity';
import { clearAllReminders } from '@/services/notifications/reminders';
import { saveWidget } from '@/services/today-widget';
import { useAppFonts } from '@/theme/fonts';
import { ThemeProvider, useTheme } from '@/theme/theme-provider';

holdSplash();
startConnectivityMonitor();

function ThemedApp({ redirectAfterSwitch, onRedirectHandled }: { redirectAfterSwitch: boolean; onRedirectHandled: () => void }) {
  const { colors } = useTheme();
  const onboarded = useOnboarded();
  const resolved = onboarded.data !== undefined;
  const { activeProfile, syncActiveName, markSetUp } = useProfiles();
  const personName = useProfile().data?.name;

  // An account rebuilt after its list was lost gets its name back from its own profile.
  useEffect(() => {
    if (personName && isRecoveredName(activeProfile.name)) syncActiveName(personName);
  }, [personName, activeProfile.name, syncActiveName]);

  // The start-up account list only lists accounts that are set up (or several).
  useEffect(() => {
    if (onboarded.data !== undefined) markSetUp(onboarded.data);
  }, [onboarded.data, markSetUp]);

  // Keep the splash up until we know which side of the gate to render.
  useEffect(() => {
    if (resolved) appReady();
  }, [resolved]);

  useEffect(() => {
    if (!resolved || !redirectAfterSwitch) return;
    onRedirectHandled();
    router.replace(onboarded.data ? '/' : '/onboarding');
  }, [resolved, redirectAfterSwitch, onboarded.data, onRedirectHandled]);

  // A widget tap that had to wait for the profile list or PIN screen.
  const linkChecked = useRef(false);
  useEffect(() => {
    if (!resolved || redirectAfterSwitch || linkChecked.current) return;
    linkChecked.current = true;
    const link = takeHeldLink();
    if (!link || !onboarded.data) return;
    // The router may have kept the link too: start from Today so it opens once, with Today behind it.
    router.replace('/');
    router.push(link);
  }, [resolved, redirectAfterSwitch, onboarded.data]);
  useEffect(() => dropOldLink, []);

  useEffect(() => {
    if (onboarded.data !== false) return;
    void clearAllReminders().catch(() => {});
    saveWidget({ state: 'empty' });
  }, [onboarded.data]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  const navTheme = useMemo(() => {
    const base = DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.accent,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
      },
    };
  }, [colors]);

  return (
    <NavThemeProvider value={navTheme}>
      {onboarded.data === true ? <AppTasks /> : null}
      {resolved ? (
        <LiveTrackingProvider>
          {/* As in Kanakkukit: adding or recording opens as a circle from the tap, the rest moves as the phone does. */}
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
            {/* Onboarding until a profile + goal exist; then the app. */}
            <Stack.Protected guard={onboarded.data === true}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="settings/profile" />
              <Stack.Screen name="settings/goals" />
              <Stack.Screen name="settings/daily-goals" />
              <Stack.Screen name="settings/units" />
              <Stack.Screen name="food/add" options={RIPPLE_ROUTE} />
              <Stack.Screen name="food/[foodId]" />
              <Stack.Screen name="food/custom" />
              <Stack.Screen name="food/item/[itemId]" />
              <Stack.Screen name="food/template/[templateId]" />
              <Stack.Screen name="food/save-meal" />
              <Stack.Screen name="weight/log" options={RIPPLE_ROUTE} />
              <Stack.Screen name="analyze/index" options={RIPPLE_ROUTE} />
              <Stack.Screen name="analyze/barcode" />
              <Stack.Screen name="analyze/review/[analysisId]" />
              <Stack.Screen name="food/product/[productId]" />
              <Stack.Screen name="food/product/edit" />
              <Stack.Screen name="workout/new" options={RIPPLE_ROUTE} />
              <Stack.Screen name="track" options={RIPPLE_ROUTE} />
              <Stack.Screen name="workout/strength" />
              <Stack.Screen name="workout/cardio" />
              <Stack.Screen name="workout/routines" />
              <Stack.Screen name="workout/routine" />
              <Stack.Screen name="workout/[workoutId]" />
              <Stack.Screen name="exercise/index" />
              <Stack.Screen name="exercise/[exerciseId]" />
              <Stack.Screen name="weight/history" />
              <Stack.Screen name="measurements/log" options={RIPPLE_ROUTE} />
              <Stack.Screen name="reports/day" />
              <Stack.Screen name="reports/week" />
              <Stack.Screen name="reports/month" />
              <Stack.Screen name="reports/custom" />
              <Stack.Screen name="settings/reminders" />
              <Stack.Screen name="settings/health" />
              <Stack.Screen name="settings/data" />
            </Stack.Protected>
            {/* While the app's group is closed, the router opens the first allowed screen: keep the
                setup ahead of the shared screens below, or a new account would land on Accounts. */}
            <Stack.Protected guard={onboarded.data === false}>
              <Stack.Screen name="onboarding" />
            </Stack.Protected>
            {/* Profile switcher is reachable from both onboarding and the app. */}
            <Stack.Screen name="settings/profiles" />
            {/* Restore is reachable from onboarding as well as from Data & storage. */}
            <Stack.Screen name="restore" />
            {/* Privacy policy: also opened by Health Connect's privacy link. */}
            <Stack.Screen name="about/privacy" />
          </Stack>
        </LiveTrackingProvider>
      ) : null}
    </NavThemeProvider>
  );
}

/** Any uncaught render error below the root shows a recoverable error screen. */
export { AppErrorScreen as ErrorBoundary };

function ActiveProfileApp() {
  const { activeProfile, locked, choosing } = useProfiles();
  const prevIdRef = useRef(activeProfile.id);
  const [redirectAfterSwitch, setRedirectAfterSwitch] = useState(false);

  useEffect(() => {
    if (prevIdRef.current !== activeProfile.id) {
      prevIdRef.current = activeProfile.id;
      setRedirectAfterSwitch(true);
    }
  }, [activeProfile.id]);

  // On start: pick who's using the app (or create an account) before opening any account.
  if (choosing) {
    return (
      <ThemeProvider>
        <AccountPicker />
      </ThemeProvider>
    );
  }

  // Nothing of a locked account (not even its database) is opened until unlocked.
  if (locked) {
    return (
      <ThemeProvider>
        <LockScreen />
      </ThemeProvider>
    );
  }

  return (
    <DatabaseProvider key={activeProfile.id} dbName={activeProfile.dbName}>
      <ThemeProvider>
        <QueryProvider key={activeProfile.id}>
          <ThemedApp redirectAfterSwitch={redirectAfterSwitch} onRedirectHandled={() => setRedirectAfterSwitch(false)} />
        </QueryProvider>
      </ThemeProvider>
    </DatabaseProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useAppFonts();
  // The splash is hidden by ThemedApp once the onboarding gate is resolved.
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }} onTouchStart={trackTouch}>
      <ProfilesProvider>
        <ActiveProfileApp />
      </ProfilesProvider>
      <ThemeProvider>
        <ToastHost />
      </ThemeProvider>
      <Launch />
    </GestureHandlerRootView>
  );
}
