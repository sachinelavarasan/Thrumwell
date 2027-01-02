import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

/** One flowing line, 360 wide; the others are the same line a little lower. */
const LINE = 'M0 52 C40 20 76 24 112 62 C152 106 186 118 226 74 C262 32 292 14 360 20';
const LINES = Array.from({ length: 7 }, (_, i) => i * 11);

/** Fine contour lines behind the card's content. Decoration only. */
function Contours() {
  const { colors } = useTheme();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.contours}>
      <Svg width="100%" height="100%" viewBox="0 0 360 190" preserveAspectRatio="none">
        {LINES.map((y) => (
          <Path
            key={y}
            d={LINE}
            transform={`translate(0 ${y})`}
            fill="none"
            stroke={colors.featureLine}
            strokeOpacity={0.55}
            strokeWidth={1}
          />
        ))}
      </Svg>
    </View>
  );
}

/** The one dark green card on a screen, for what the screen is about. Inside it use the `onFeature`, `lime` and `feature*` colours. */
export function FeatureCard({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.feature }]}>
      <Contours />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.hero, padding: Space.lg, gap: Space.lg, overflow: 'hidden' },
  contours: { position: 'absolute', left: 0, right: 0, top: 56, height: 190 },
});
