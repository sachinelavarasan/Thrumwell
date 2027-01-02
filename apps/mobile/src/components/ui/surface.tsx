import { View, type ViewProps } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

export interface SurfaceProps extends ViewProps {
  /** Standard inner padding (default true). */
  padded?: boolean;
  /** One step up from the surface: for highlights inside open layouts. */
  muted?: boolean;
  /** The one card a screen is about: roomier, with a softer corner. */
  hero?: boolean;
}

/**
 * A quiet panel: white, lifted off the page by a soft shadow. Use it for things that are genuinely grouped
 * (a list of settings, a key summary) — most sections should sit directly on
 * the background and be grouped by spacing and type instead.
 */
export function Surface({ padded = true, muted, hero, style, ...rest }: SurfaceProps) {
  const { colors, card } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: muted ? colors.surfaceMuted : colors.surface,
          borderRadius: hero ? Radius.hero : Radius.lg,
          padding: padded ? (hero ? Space.xl : Space.lg) : 0,
          overflow: 'hidden',
        },
        muted ? null : card,
        style,
      ]}
      {...rest}
    />
  );
}
