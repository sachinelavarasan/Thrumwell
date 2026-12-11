import { StyleSheet, View } from 'react-native';

import { Space, type ColorToken } from '@/theme/tokens';

import { ProgressBar } from './progress-bar';
import { AppText } from './text';

/** "Protein  62 / 140 g" with a bar. Over target is stated in words, not color alone. */
export function MacroProgress({
  label,
  value,
  target,
  unit,
  color,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
  color: ColorToken;
}) {
  const v = Math.round(value);
  const t = Math.round(target);
  const over = t > 0 && v > t;
  return (
    <View style={styles.wrap}>
      <AppText variant="caption">{label}</AppText>
      <View style={styles.row}>
        <AppText variant="h3" color={over ? 'warning' : 'text'} numeric>
          {v}
        </AppText>
        <AppText variant="caption" color="textTertiary" numeric>
          / {t} {unit}
          {over ? ` · ${v - t} over` : ''}
        </AppText>
      </View>
      <ProgressBar value={v} target={t} color={color} height={4} accessibilityLabel={`${label} ${v} of ${t} ${unit}`} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Space.xs, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
});
