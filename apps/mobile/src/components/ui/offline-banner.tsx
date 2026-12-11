import { StyleSheet, View } from 'react-native';

import { useIsOffline } from '@/services/network/connectivity';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { Icon } from './icon';
import { AppText } from './text';

/** Subtle inline offline indicator (plan §2). Renders nothing when online. */
export function OfflineBanner() {
  const offline = useIsOffline();
  const { colors } = useTheme();
  if (!offline) return null;
  return (
    <View
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      style={[styles.pill, { backgroundColor: colors.surfaceMuted }]}>
      <Icon name="cloud-off-outline" size={16} color="textSecondary" />
      <AppText variant="caption">Offline · everything still works except AI and barcode lookup</AppText>
    </View>
  );
}

/**
 * Contextual "internet required" message for an online-only feature
 * (plan §2, state 3). Use in place of the feature, never full-screen.
 */
export function InternetRequired({ feature, fallback }: { feature: string; fallback?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.warningMuted }]} accessibilityRole="alert">
      <Icon name="wifi-off" size={20} color="warning" />
      <View style={styles.cardText}>
        <AppText variant="bodyStrong">Internet connection required</AppText>
        <AppText variant="bodySecondary" color="text">
          Connect to the internet to {feature}.{fallback ? ` ${fallback}` : ''}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.pill,
  },
  card: { flexDirection: 'row', gap: Space.md, padding: Space.lg, borderRadius: Radius.lg },
  cardText: { flex: 1, gap: Space.xs },
});
