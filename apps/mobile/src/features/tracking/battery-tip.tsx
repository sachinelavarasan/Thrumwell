import * as Battery from 'expo-battery';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, Surface } from '@/components/ui';
import { Space } from '@/theme/tokens';

/** Vendor-specific guides (Xiaomi, Samsung, Oppo…) for keeping apps running in the background. */
export const BRAND_TIPS_URL = 'https://dontkillmyapp.com';

/** Is Android allowed to pause Thrumwell in the background? (false off Android or if unknown) */
async function batteryRestricted(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    return (await Battery.isBatteryOptimizationEnabledAsync()) === true;
  } catch {
    return false;
  }
}

/**
 * Many phones (especially Xiaomi, Samsung, Oppo, Vivo, OnePlus) stop
 * background work to save battery, which can cut a run short. Shown before
 * starting when battery optimisation applies to Thrumwell; disappears once
 * the user allows unrestricted battery use.
 */
export function BatteryTip() {
  const [restricted, setRestricted] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const check = useCallback(() => {
    void batteryRestricted().then(setRestricted);
  }, []);

  useEffect(() => {
    check();
    // Re-check when coming back from system settings.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  if (!restricted || dismissed) return null;

  return (
    <Surface muted style={styles.card}>
      <View style={styles.head}>
        <Icon name="battery-alert-variant-outline" size={20} color="warning" />
        <AppText variant="bodyStrong" style={styles.flex}>
          Your phone may stop tracking to save battery
        </AppText>
      </View>
      <AppText variant="bodySecondary">
        To keep recording with the screen off, set Thrumwell’s battery use to Unrestricted: open settings, then Battery →
        Unrestricted (on some phones: Battery → Don’t optimise, or allow background activity).
      </AppText>
      <Button
        label="Open battery settings"
        icon="cog-outline"
        variant="secondary"
        onPress={() => void Linking.openSettings()}
        fullWidth
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label="Tips for my phone" variant="ghost" onPress={() => void Linking.openURL(BRAND_TIPS_URL)} fullWidth />
        </View>
        <View style={styles.flex}>
          <Button label="Not now" variant="ghost" onPress={() => setDismissed(true)} fullWidth />
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  row: { flexDirection: 'row', gap: Space.sm },
});
