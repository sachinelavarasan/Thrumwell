import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space, TouchTarget, Typography } from '@/theme/tokens';

import { Icon } from './icon';

export function SearchInput({
  value,
  onChangeText,
  placeholder,
  label = 'Search',
  autoFocus,
  onSpeak,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  label?: string;
  autoFocus?: boolean;
  /** Shows a microphone while the field is empty. */
  onSpeak?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
      <Icon name="magnify" color="textSecondary" size={20} />
      <TextInput
        accessibilityLabel={label}
        accessibilityRole="search"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        selectionColor={colors.accent}
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={[styles.input, Typography.body, { color: colors.text }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => onChangeText('')} hitSlop={12}>
          <Icon name="close-circle" color="textTertiary" size={20} />
        </Pressable>
      ) : onSpeak ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Add by voice" onPress={onSpeak} hitSlop={12}>
          <Icon name="microphone-outline" color="accent" size={22} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: TouchTarget,
    borderWidth: Border.width,
    borderRadius: Radius.pill,
    paddingHorizontal: Space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  input: { flex: 1, paddingVertical: Space.sm },
});
