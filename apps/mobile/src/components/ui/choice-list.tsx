import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space, TouchTarget } from '@/theme/tokens';

import { Icon } from './icon';
import { AppText } from './text';

export interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
}

/** Vertical single-select list with descriptions (radio semantics). */
export function ChoiceList<T extends string>({
  value,
  options,
  onChange,
  accessibilityLabel,
}: {
  value: T | undefined;
  options: readonly Choice<T>[];
  onChange: (v: T) => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={styles.list}>
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={opt.description ? `${opt.label}. ${opt.description}` : opt.label}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [
              styles.option,
              {
                backgroundColor: selected ? colors.accentMuted : colors.surface,
                borderColor: selected ? colors.accent : colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View style={styles.text}>
              <AppText variant="bodyStrong">{opt.label}</AppText>
              {opt.description ? <AppText variant="bodySecondary">{opt.description}</AppText> : null}
            </View>
            <Icon name={selected ? 'radiobox-marked' : 'radiobox-blank'} color={selected ? 'accent' : 'textTertiary'} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Space.sm },
  option: {
    minHeight: TouchTarget + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    borderRadius: Radius.md,
    borderWidth: Border.width,
  },
  text: { flex: 1, gap: 2 },
});
