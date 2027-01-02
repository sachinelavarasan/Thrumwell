import { Children, isValidElement, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Space } from '@/theme/tokens';

import { columnsFor, packRows } from './bento-rows';

/** Sets how many columns its content takes in a `BentoGrid`. Anything else in the grid takes one. */
export function BentoItem({ children }: { span: number; children: ReactNode }) {
  return <>{children}</>;
}

/**
 * Small tiles side by side, equal in height within a row. For compact facts
 * that are read together; a screen should mix it with open sections, one hero
 * and plain lists rather than put everything in tiles.
 */
export function BentoGrid({ columns = 2, children }: { columns?: 2 | 3 | 4 | 5; children: ReactNode }) {
  const fit = columnsFor(columns, useWindowDimensions());
  const items = Children.toArray(children);
  const spans = items.map((c) => (isValidElement<{ span: number }>(c) && c.type === BentoItem ? Math.min(c.props.span, fit) : 1));
  return (
    <View style={styles.grid}>
      {packRows(spans, fit).map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((i) => (
            <View key={i} style={{ flex: spans[i]! }}>
              {items[i]}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: Space.md },
  row: { flexDirection: 'row', gap: Space.md },
});
