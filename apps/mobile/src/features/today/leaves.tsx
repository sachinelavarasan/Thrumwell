import { StyleSheet, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';

/** One leaf, 60 long, growing up from its stem at 0,0. */
const LEAF = 'M0 0 C-20 -16 -17 -44 0 -60 C17 -44 20 -16 0 0 Z';
const VEIN = 'M0 -4 L0 -46';
/** Stem position, lean and size: fanned out so no two overlap. */
const LEAVES = [
  'translate(2 74) rotate(20) scale(1.1)',
  'translate(6 84) rotate(76) scale(1.2)',
  'translate(2 96) rotate(132) scale(0.85)',
];

function Sprig({ flip }: { flip?: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg width={84} height={150} viewBox="0 0 84 150" style={flip ? styles.flip : null}>
      {LEAVES.map((t) => (
        <G key={t} transform={t}>
          <Path d={LEAF} fill={colors.leaf} />
          <Path d={VEIN} stroke={colors.background} strokeWidth={1.5} strokeLinecap="round" />
        </G>
      ))}
    </Svg>
  );
}

/** Quiet leaves at both edges behind the calorie ring. Decoration only. */
export function Leaves() {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.wrap}>
      <Sprig />
      <Sprig flip />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flip: { transform: [{ scaleX: -1 }] },
});
