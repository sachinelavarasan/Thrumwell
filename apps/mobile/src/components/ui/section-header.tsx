import { Pressable, StyleSheet, View } from 'react-native';

import { Space } from '@/theme/tokens';

import { AppText } from './text';

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.row}>
      <AppText variant="h2" accessibilityRole="header" style={styles.title}>
        {title}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={12}>
          <AppText variant="bodySecondary" color="accent">
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Space.md,
    marginBottom: Space.md,
  },
  // Fills the row: sized to its own text, Android can round down and drop the last word.
  title: { flex: 1 },
});
