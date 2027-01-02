import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, TouchTarget, type ColorToken } from '@/theme/tokens';

import { Icon, type IconName } from './icon';

export function IconButton({
  icon,
  label,
  onPress,
  color = 'text',
  filled,
  outlined,
}: {
  icon: IconName;
  /** Required: icon-only controls need a spoken label. */
  label: string;
  onPress: () => void;
  color?: ColorToken;
  filled?: boolean;
  /** White with a thin edge, for a button that stands alone on the page. */
  outlined?: boolean;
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
        outlined && { borderWidth: Border.width, borderColor: colors.border },
        { backgroundColor: outlined ? colors.surface : filled ? colors.surfaceMuted : 'transparent', opacity: pressed ? 0.6 : 1 },
      ]}>
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { width: TouchTarget, height: TouchTarget, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
