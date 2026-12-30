import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space } from '@/theme/tokens';

import { AppText } from './text';

const HEIGHT = 40;

/** One choice out of several short ones, wrapping onto more lines. For two to four, use `SegmentedControl`. */
export function ChipGroup<T extends string>({
  value,
  options,
  onChange,
  accessibilityLabel,
}: {
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            // Rows are 8 apart, so this reaches the 48 minimum without overlapping.
            hitSlop={4}
            style={({ pressed }) => [
              styles.chip,
              {
                borderColor: on ? colors.accent : colors.borderStrong,
                backgroundColor: on ? colors.accentMuted : colors.surface,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <AppText variant="bodySecondary" color={on ? 'accent' : 'text'}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  chip: {
    minHeight: HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: Space.lg,
    borderWidth: Border.width,
    borderRadius: Radius.pill,
  },
});
