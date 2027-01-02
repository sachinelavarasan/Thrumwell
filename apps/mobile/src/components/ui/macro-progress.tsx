import { StyleSheet, View } from 'react-native';

import { Space, type ColorToken } from '@/theme/tokens';

import { ProgressBar } from './progress-bar';
import { AppText } from './text';

const fmt = (n: number) => n.toLocaleString('en-US');

/** "Protein  62 / 140 g" with a bar. Over target is stated in words, not color alone. */
export function MacroProgress({
  label,
  value,
  target,
  unit,
  color,
  atLeast,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
  color: ColorToken;
  /** A target to reach (protein, fiber): passing it is not a warning. */
  atLeast?: boolean;
}) {
  const v = Math.round(value);
  const t = Math.round(target);
  const over = !atLeast && t > 0 && v > t;
  const reached = atLeast && t > 0 && v >= t;
  return (
    <View style={styles.wrap}>
      <AppText variant="caption">{label}</AppText>
      <View style={styles.row}>
        <AppText variant="h3" color={over ? 'warning' : 'text'} numeric>
          {fmt(v)}
        </AppText>
        <AppText variant="caption" color="textTertiary" numeric>
          {t > 0 ? `/ ${fmt(t)} ` : ''}
          {unit}
          {over ? ` · ${fmt(v - t)} over` : reached ? ' · reached' : ''}
        </AppText>
      </View>
      <ProgressBar value={v} target={t} color={color} height={4} accessibilityLabel={t > 0 ? `${label} ${v} of ${t} ${unit}` : `${label} ${v} ${unit}, no target`} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Space.xs, flex: 1 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
});
