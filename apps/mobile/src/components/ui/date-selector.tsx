import { StyleSheet, View } from 'react-native';

import { Space } from '@/theme/tokens';

import { IconButton } from './icon-button';
import { AppText } from './text';

/** Previous / next day stepper with a centered label. */
export function DateSelector({
  label,
  onPrevious,
  onNext,
  canGoNext = true,
}: {
  label: string;
  onPrevious: () => void;
  onNext: () => void;
  canGoNext?: boolean;
}) {
  return (
    <View style={styles.row}>
      <IconButton icon="chevron-left" label="Previous day" onPress={onPrevious} />
      <AppText variant="h3" align="center" style={styles.label} accessibilityLiveRegion="polite">
        {label}
      </AppText>
      {canGoNext ? <IconButton icon="chevron-right" label="Next day" onPress={onNext} /> : <View style={styles.spacer} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  label: { flex: 1 },
  spacer: { width: 48 },
});
