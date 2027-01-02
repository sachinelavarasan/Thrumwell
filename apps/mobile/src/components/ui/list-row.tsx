import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space, TouchTarget, type ColorToken } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { AppText } from './text';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: ColorToken;
  /** Trailing text value, e.g. "kg" or "1,850 kcal". */
  value?: string;
  /** Trailing custom node (switch, badge…). Overrides `value`. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Hide the bottom hairline (last row in a group). */
  last?: boolean;
  /** Set straight on the page, so no side padding. Inside a card, leave it out. */
  flush?: boolean;
}

const ICON_TILE = 40;

/** Settings-style row: icon tile, title/subtitle, trailing value; inset hairline between rows. */
export function ListRow({
  title,
  subtitle,
  icon,
  iconColor = 'textSecondary',
  value,
  trailing,
  onPress,
  last,
  flush,
}: ListRowProps) {
  const { colors } = useTheme();
  const content = (
    <View style={[styles.row, flush && styles.flush]}>
      {icon ? (
        <View style={[styles.tile, { backgroundColor: colors.surfaceMuted }]}>
          <Icon name={icon} size={20} color={iconColor} />
        </View>
      ) : null}
      <View style={styles.text}>
        <AppText variant="bodyStrong">{title}</AppText>
        {subtitle ? <AppText variant="bodySecondary">{subtitle}</AppText> : null}
      </View>
      {trailing ??
        (value ? (
          <AppText variant="bodySecondary" numeric>
            {value}
          </AppText>
        ) : null)}
      {onPress && !trailing ? <Icon name="chevron-right" color="textTertiary" size={18} /> : null}
      {!last ? (
        <View
          style={[
            styles.divider,
            { backgroundColor: colors.border, left: (flush ? 0 : Space.lg) + (icon ? ICON_TILE + Space.md : 0) },
          ]}
        />
      ) : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      android_ripple={{ color: colors.surfaceMuted }}
      style={({ pressed }) => pressed && { backgroundColor: colors.surfaceMuted }}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TouchTarget + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
  },
  flush: { paddingHorizontal: 0 },
  tile: { width: ICON_TILE, height: ICON_TILE, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  divider: { position: 'absolute', right: 0, bottom: 0, height: Border.width },
});
