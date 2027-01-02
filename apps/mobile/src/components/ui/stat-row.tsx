import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Space, type ColorToken } from '@/theme/tokens';

import { columnsFor, packRows } from './bento-rows';
import { Icon, type IconName } from './icon';
import { AppText } from './text';

export interface Stat {
  label: string;
  value: string;
  unit?: string;
  icon?: IconName;
  color?: ColorToken;
}

/** Two to four figures in a line with thin rules between them: the open alternative to a row of tiles. */
export function StatRow({ items }: { items: readonly Stat[] }) {
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const rows = packRows(
    items.map(() => 1),
    columnsFor(items.length, window),
  );
  return (
    <View style={styles.rows}>
      {rows.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map((i, at) => {
            const s = items[i]!;
            return (
              <View
                key={s.label}
                style={[styles.stat, at > 0 && [styles.ruled, { borderLeftColor: colors.border }]]}
                accessible
                accessibilityLabel={`${s.label}: ${s.value}${s.unit ? ` ${s.unit}` : ''}`}>
                <View style={styles.head}>
                  {s.icon ? <Icon name={s.icon} size={14} color={s.color ?? 'textSecondary'} /> : null}
                  <AppText variant="caption" numberOfLines={1} style={styles.shrink}>
                    {s.label}
                  </AppText>
                </View>
                <View style={styles.value}>
                  <AppText variant="h2" numeric numberOfLines={1} adjustsFontSizeToFit style={styles.shrink}>
                    {s.value}
                  </AppText>
                  {s.unit ? <AppText variant="caption">{s.unit}</AppText> : null}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: Space.lg },
  row: { flexDirection: 'row', gap: Space.md },
  stat: { flex: 1, gap: Space.xs },
  ruled: { borderLeftWidth: 1, paddingLeft: Space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  shrink: { flexShrink: 1 },
});
