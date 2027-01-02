import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';
import { Brand, Radius, type ColorToken } from '@/theme/tokens';

/** Height of the mark relative to its width. */
export const BRAND_MARK_RATIO = 624 / 655;

/**
 * The Thrumwell "T" as vectors, so it stays sharp at any size. Decorative: name the app in text beside it.
 * `part` draws one of its two leaves, in the place it has in the whole mark. `color` replaces the gradients.
 */
export function BrandMark({ width, part, color }: { width: number; part?: 'crossbar' | 'stem'; color?: ColorToken }) {
  const { colors } = useTheme();
  const flat = color && colors[color];
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Svg width={width} height={width * BRAND_MARK_RATIO} viewBox="205 238 655 624">
        <Defs>
          <LinearGradient id="crossbar" x1="0" y1="0.6" x2="1" y2="0.3">
            {Brand.crossbar.map((c, i) => (
              <Stop key={c} offset={i / 2} stopColor={c} />
            ))}
          </LinearGradient>
          <LinearGradient id="stem" x1="0.1" y1="1" x2="0.9" y2="0">
            {Brand.stem.map((c, i) => (
              <Stop key={c} offset={i / 2} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        {part === 'stem' ? null : (
          <Path
            fill={flat ?? 'url(#crossbar)'}
            d="M205 522C212 360 310 254 465 254H740Q820 254 860 238C852 370 770 465 645 465H430Q280 467 205 522Z"
          />
        )}
        {part === 'crossbar' ? null : (
          <Path
            fill={flat ?? 'url(#stem)'}
            d="M645 471C642 520 637 560 633 600C625 750 510 858 357 862V710C357 580 470 476 645 471Z"
          />
        )}
      </Svg>
    </View>
  );
}

/** The mark in lime on a dark green tile, as it sits at the top of each tab. */
export function LogoTile() {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.accent }]}>
      <BrandMark width={20} color="lime" />
    </View>
  );
}

/** Corner radii of the logo's leaf: two round corners, two pointed ones. */
export function leafCorners(round: number, point: number): ViewStyle {
  return {
    borderTopLeftRadius: round,
    borderBottomRightRadius: round,
    borderTopRightRadius: point,
    borderBottomLeftRadius: point,
  };
}

/** A square leaf, e.g. behind an account's initial. */
export function Leaf({
  size,
  color,
  style,
  children,
}: {
  size: number;
  color: ColorToken;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.leaf,
        leafCorners(size * 0.6, size * 0.1),
        { width: size, height: size, backgroundColor: colors[color] },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { width: 32, height: 32, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  leaf: { alignItems: 'center', justifyContent: 'center' },
});
