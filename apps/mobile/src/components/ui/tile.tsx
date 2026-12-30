import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, Tones, type Tone } from '@/theme/tokens';

import { Icon, type IconName } from './icon';
import { IconBadge } from './icon-badge';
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
      {icon ? (
        tinted ? (
          <View style={styles.bareIcon}>
            <Icon name={icon} size={24} color={t.ink} />
          </View>
        ) : (
          <IconBadge icon={icon} tone={tone} size={ICON} />
        )
      ) : null}
      <View style={styles.text}>
        {value === undefined ? null : (
          <View style={styles.value}>
            <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit style={styles.figure}>
              {value}
            </AppText>
            {unit ? <AppText variant="caption">{unit}</AppText> : null}
          </View>
        )}
        <AppText variant={value === undefined ? 'h3' : 'bodySecondary'}>{label}</AppText>
        {caption ? <AppText variant="caption">{caption}</AppText> : null}
      </View>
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

const ICON = 40;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tile: { flexGrow: 1, borderRadius: Radius.lg, padding: Space.lg, gap: Space.lg, justifyContent: 'space-between' },
  bareIcon: { height: ICON, justifyContent: 'center' },
  text: { gap: 2 },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  figure: { flexShrink: 1 },
});
