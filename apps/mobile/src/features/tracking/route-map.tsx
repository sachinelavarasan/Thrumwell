import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { AppText } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { FontFamily, Radius, Space } from '@/theme/tokens';

import { type GeoPoint, layoutRoute, type XY } from './route-geometry';

const pts = (line: XY[]) => line.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/**
 * The route of a tracked walk or run as an outline: drawn from the GPS points
 * saved on the device, with no map tiles, so nothing is fetched or sent.
 */
export function RouteMap({ route, height = 220 }: { route: readonly (readonly GeoPoint[])[]; height?: number }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const layout = layoutRoute(route, width, height);
  const paused = (layout?.gaps.length ?? 0) > 0;
  /** Start and finish markers would overlap. */
  const loop = !!layout && Math.hypot(layout.start.x - layout.end.x, layout.start.y - layout.end.y) < 14;
  const km = layout ? (layout.distanceM / 1000).toFixed(2) : null;

  return (
    <View style={styles.wrap}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={
          km ? `Route map, ${km} km${paused ? `, ${layout!.gaps.length} pause${layout!.gaps.length > 1 ? 's' : ''}` : ''}` : 'Route map'
        }
        style={[styles.canvas, { height, backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
        {layout ? (
          <Svg width={width} height={height}>
            {layout.gaps.map(([a, b], i) => (
              <Line
                key={`gap-${i}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={colors.textTertiary}
                strokeWidth={2}
                strokeDasharray="4 6"
                strokeLinecap="round"
              />
            ))}
            {layout.segments.map((line, i) => (
              <Polyline
                key={`seg-${i}`}
                points={pts(line)}
                fill="none"
                stroke={colors.accent}
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {layout.kmMarkers.map((m) => (
              <SvgText
                key={`km-${m.km}`}
                x={m.at.x}
                y={m.at.y - 8}
                fill={colors.textSecondary}
                fontSize={11}
                fontFamily={FontFamily.semiBold}
                textAnchor="middle">
                {m.km}
              </SvgText>
            ))}
            {layout.kmMarkers.map((m) => (
              <Circle key={`kmdot-${m.km}`} cx={m.at.x} cy={m.at.y} r={3} fill={colors.text} />
            ))}
            {loop ? (
              // Finished where it started: the finish rings the start dot instead of hiding it.
              <Circle cx={layout.start.x} cy={layout.start.y} r={11} fill={colors.surfaceMuted} stroke={colors.text} strokeWidth={2.5} />
            ) : null}
            <Circle cx={layout.start.x} cy={layout.start.y} r={7} fill={colors.positive} stroke={colors.surfaceMuted} strokeWidth={3} />
            {loop ? null : (
              <Circle cx={layout.end.x} cy={layout.end.y} r={7} fill={colors.text} stroke={colors.surfaceMuted} strokeWidth={3} />
            )}
          </Svg>
        ) : null}
      </View>
      <View style={styles.legend}>
        <Key color={colors.positive} label="Start" />
        <Key color={colors.text} label={loop ? 'Finish (ring)' : 'Finish'} />
        {layout?.kmMarkers.length ? <AppText variant="caption">Numbers mark each km</AppText> : null}
        {paused ? <AppText variant="caption">Dashed = paused</AppText> : null}
      </View>
    </View>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.key}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Space.sm },
  canvas: { borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Space.lg, rowGap: Space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  dot: { width: 8, height: 8, borderRadius: Radius.pill },
});
