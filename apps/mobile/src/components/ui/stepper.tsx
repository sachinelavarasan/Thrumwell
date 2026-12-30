import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space } from '@/theme/tokens';

import { IconButton } from './icon-button';
import { AppText } from './text';

/** − value + control for small bounded numbers (servings, sets). */
export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = step,
  max = 99,
  format = String,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
}) {
  const { colors } = useTheme();
  const round = (n: number) => Math.round(n * 100) / 100;
  return (
    <View style={[styles.row, { borderColor: colors.borderStrong, backgroundColor: colors.surface }]}>
      <IconButton
        icon="minus"
        label={`Decrease ${label.toLowerCase()}`}
        color={value <= min ? 'textTertiary' : 'text'}
        onPress={() => onChange(round(Math.max(min, value - step)))}
      />
      <AppText
        variant="h3"
        numeric
        align="center"
        style={styles.value}
        accessibilityLabel={`${label}: ${format(value)}`}
        accessibilityLiveRegion="polite">
        {format(value)}
      </AppText>
      <IconButton
        icon="plus"
        label={`Increase ${label.toLowerCase()}`}
        color={value >= max ? 'textTertiary' : 'text'}
        onPress={() => onChange(round(Math.min(max, value + step)))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: Border.width,
    borderRadius: Radius.pill,
    paddingHorizontal: Space.xs,
  },
  value: { flex: 1 },
});
