import { Text, type TextProps } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Typography, VariantColor, type ColorToken, type TextVariant } from '@/theme/tokens';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: ColorToken;
  /** Tabular figures so numbers line up (calories, weights, stats). */
  numeric?: boolean;
  align?: 'left' | 'center' | 'right';
}

export function AppText({ variant = 'body', color, numeric, align, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        Typography[variant],
        { color: colors[color ?? VariantColor[variant]] },
        numeric && { fontVariant: ['tabular-nums'] },
        align && { textAlign: align },
        style,
      ]}
      {...rest}
    />
  );
}
