import type { ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Icon } from '@/components/ui';
import { ThemeProvider } from '@/theme/theme-provider';
import { Colors, MaxContentWidth, Space } from '@/theme/tokens';

/**
 * Last-resort screen for a render error anywhere in the app (exported as the
 * root layout's `ErrorBoundary`). Says the data is safe, offers a retry, and
 * shows the error text only in development — no error details or personal data
 * are logged or sent anywhere.
 */
export function AppErrorScreen({ error, retry }: ErrorBoundaryProps) {
  // A crash before the onboarding gate resolves would otherwise leave the splash up.
  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <ThemeProvider>
      <SafeAreaView style={styles.root}>
        <View style={styles.column}>
          <Icon name="alert-circle-outline" size={40} color="warning" />
          <AppText variant="h1" accessibilityRole="header">
            Something went wrong
          </AppText>
          <AppText variant="body" color="textSecondary">
            This screen hit an unexpected error. Your data is safe on this device — nothing was lost or sent anywhere.
          </AppText>
          {__DEV__ ? (
            <AppText variant="caption" color="textTertiary" selectable>
              {error.message}
            </AppText>
          ) : null}
          <Button label="Try again" icon="refresh" onPress={() => void retry()} fullWidth />
        </View>
      </SafeAreaView>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background, justifyContent: 'center' },
  column: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Space.xl, gap: Space.lg },
});
