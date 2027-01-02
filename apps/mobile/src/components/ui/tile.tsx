import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { FontFamily, Radius, Space, Tones, type Tone } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { PressableScale } from './motion';
import { AppText } from './text';

export interface TileProps {
  label: string;
  /** The figure. Leave out for a tile that is only a way in. */
  value?: string;
  unit?: string;
  caption?: string;
  icon?: IconName;
  tone?: Tone;
  /** Paints the whole tile in its tone. For one or two tiles that matter most; the rest stay white. */
  tinted?: boolean;
  onPress?: () => void;
  /** For tiles that pick what is shown nearby: tells TalkBack which one is on. */
  selected?: boolean;
  /** Replaces the spoken "label: value unit". */
  accessibilityLabel?: string;
  /** A small chart or bar under the figure. */
  children?: ReactNode;
}

/** One compact fact in a `BentoGrid`. Fills its cell, so tiles in a row line up. */
export function Tile({
  label,
  value,
  unit,
  caption,
  icon,
  tone = 'neutral',
  tinted,
  onPress,
  selected,
  accessibilityLabel,
  children,
}: TileProps) {
  const { colors, card } = useTheme();
  const t = Tones[tone];
  const spoken =
    accessibilityLabel ??
    [value === undefined ? label : `${label}: ${value}${unit ? ` ${unit}` : ''}`, caption].filter(Boolean).join(', ');
  // The card's border stays, but unseen, so tinted and white tiles are the same size.
  const look = [
    styles.tile,
    card,
    { backgroundColor: colors[tinted ? t.fill : 'surface'] },
    tinted && { borderColor: 'transparent', boxShadow: 'none' },
  ];
  const content = (
    <>
      <View style={value === undefined ? styles.way : styles.head}>
        {icon ? <Icon name={icon} size={20} color={tone === 'gold' || tinted ? t.ink : 'textSecondary'} /> : null}
        <AppText
          variant={value === undefined ? 'bodyStrong' : 'bodySecondary'}
          style={value !== undefined && styles.label}>
          {label}
        </AppText>
      </View>
      {value === undefined && !caption ? null : (
        <View>
          {value === undefined ? null : (
            <View style={styles.value}>
              <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit style={styles.figure}>
                {value}
              </AppText>
              {unit ? <AppText variant="bodySecondary">{unit}</AppText> : null}
            </View>
          )}
          {caption ? <AppText variant="bodySecondary">{caption}</AppText> : null}
        </View>
      )}
      {children}
    </>
  );
  if (!onPress) {
    return (
      <View style={look} accessible accessibilityLabel={spoken}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale
      // Android squares off the corners of a view whose fill changes in place, so a new fill is a new view.
      key={tinted ? 'tinted' : 'plain'}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      outerStyle={styles.fill}
      style={look}>
      {content}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tile: { flexGrow: 1, borderRadius: Radius.lg, padding: Space.lg, gap: Space.sm },
  // Only a way in: the name gets the tile's full width.
  way: { gap: Space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  // Fills the row: sized to its own text, Android can round down and drop the last word.
  label: { flex: 1, fontFamily: FontFamily.semiBold },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  figure: { flexShrink: 1 },
});
