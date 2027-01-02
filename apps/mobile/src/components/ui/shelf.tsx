import { Children, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Space } from '@/theme/tokens';

/** A row that scrolls sideways to the screen's edges, for an open-ended set. The next item peeks in to show there is more. */
export function Shelf({ itemWidth = 148, children }: { itemWidth?: number; children: ReactNode }) {
  // Wider with large text, so names don't break into slivers.
  const width = itemWidth * Math.min(1.5, Math.max(1, useWindowDimensions().fontScale));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.bleed}
      contentContainerStyle={styles.content}>
      {Children.map(children, (c) => (
        <View style={{ width }}>{c}</View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Reaches past the page margin; the vertical room keeps the card shadows from being cut.
  bleed: { marginHorizontal: -Space.xl, marginVertical: -Space.lg },
  content: { paddingHorizontal: Space.xl, paddingVertical: Space.lg, gap: Space.md },
});
