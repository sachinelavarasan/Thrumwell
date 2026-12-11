import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, TouchTarget, type ColorToken } from '@/theme/tokens';

import { Icon, type IconName } from './icon';

export function IconButton({
  icon,
  label,
  onPress,
  color = 'text',
  filled,
}: {
  icon: IconName;
  /** Required: icon-only controls need a spoken label. */
  label: string;
  onPress: () => void;
  color?: ColorToken;
  filled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: filled ? colors.surfaceMuted : 'transparent', opacity: pressed ? 0.6 : 1 },
      ]}>
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: TouchTarget,
    height: TouchTarget,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
