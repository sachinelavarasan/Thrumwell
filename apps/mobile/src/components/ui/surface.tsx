import { View, type ViewProps } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

export interface SurfaceProps extends ViewProps {
  /** Standard inner padding (default true). */
  padded?: boolean;
  /** One step up from the surface: for highlights inside open layouts. */
  muted?: boolean;
}

/**
 * A quiet, borderless panel. Use it for things that are genuinely grouped
 * (a list of settings, a key summary) — most sections should sit directly on
 * the background and be grouped by spacing and type instead.
 */
export function Surface({ padded = true, muted, style, ...rest }: SurfaceProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: muted ? colors.surfaceMuted : colors.surface,
          borderRadius: Radius.lg,
          padding: padded ? Space.lg : 0,
          overflow: 'hidden',
        },
        style,
      ]}
      {...rest}
    />
  );
}
