import { StyleSheet, View } from 'react-native';

import { Space, type ColorToken } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

/**
 * One headline number with a label, set directly on the page (no card):
 * small label, prominent tabular value, optional unit and caption.
 */
export function MetricCard({
  label,
  value,
  unit,
  caption,
  icon,
  color = 'textSecondary',
}: {
  label: string;
  value: string;
  unit?: string;
  caption?: string;
  icon?: IconName;
  color?: ColorToken;
}) {
  return (
    <View style={styles.card} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
      <View style={styles.head}>
        {icon ? <Icon name={icon} size={14} color={color} /> : null}
        <AppText variant="caption" numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <View style={styles.valueRow}>
        <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </AppText>
        {unit ? <AppText variant="caption">{unit}</AppText> : null}
      </View>
      {caption ? (
        <AppText variant="caption" color="textTertiary">
          {caption}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, gap: Space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
});
