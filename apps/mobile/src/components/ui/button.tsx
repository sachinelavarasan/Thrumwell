import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, TouchTarget, type ColorToken } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
}

const STYLE: Record<ButtonVariant, { bg: ColorToken | null; fg: ColorToken; border: ColorToken | null }> = {
  primary: { bg: 'accent', fg: 'onAccent', border: null },
  secondary: { bg: 'surfaceMuted', fg: 'text', border: null },
  ghost: { bg: null, fg: 'accent', border: null },
  danger: { bg: 'negativeMuted', fg: 'negative', border: null },
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  disabled,
  fullWidth,
  accessibilityHint,
}: ButtonProps) {
  const { colors } = useTheme();
  const s = STYLE[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.full,
        {
          backgroundColor: s.bg ? colors[s.bg] : 'transparent',
          borderColor: s.border ? colors[s.border] : 'transparent',
          opacity: inactive ? 0.45 : pressed ? 0.75 : 1,
          transform: [{ scale: pressed && !inactive ? 0.98 : 1 }],
        },
      ]}>
      <View style={styles.row}>
        {loading ? (
          <ActivityIndicator color={colors[s.fg]} size="small" />
        ) : icon ? (
          <Icon name={icon} size={20} color={s.fg} />
        ) : null}
        <AppText variant="bodyStrong" color={s.fg}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TouchTarget,
    paddingHorizontal: Space.xl,
    borderRadius: Radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  full: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
