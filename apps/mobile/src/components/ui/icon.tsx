import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { useTheme } from '@/theme/theme-provider';
import type { ColorToken } from '@/theme/tokens';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * The app's single icon set (Material Community, outline style where available).
 * Icons are decorative: the glyph is a font character, so it is hidden from
 * screen readers — otherwise TalkBack folds it into the parent's spoken label.
 * Controls that are icon-only carry their own accessibilityLabel.
 */
export function Icon({ name, size = 22, color = 'text' }: { name: IconName; size?: number; color?: ColorToken }) {
  const { colors } = useTheme();
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={colors[color]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
