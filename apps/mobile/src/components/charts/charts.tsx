/**
 * Theme-aware data visualization components over react-native-gifted-charts
 * and lightweight custom views. Screens use these instead of the library
 * directly so styling stays consistent, interactive, and uncluttered:
 * no grid noise, readable axes, semantic token colours only.
 *
 * Charts are visual only: callers must pass an `accessibilityLabel` that
 * states the numbers in words.
 */
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { BarChart as GBarChart, LineChart as GLineChart, PieChart as GPieChart } from 'react-native-gifted-charts';

import { Icon, type IconName } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { FontFamily, Radius, Space, type ColorToken } from '@/theme/tokens';

export interface ChartPoint {
  label: string;
  value: number;
  /** Optional full label for tooltips (e.g. "Mon, 12 May"). */
  detailLabel?: string;
}

const Y_LABEL_WIDTH = 38;

function useWidth() {
  const [width, setWidth] = useState(0);
  return { width, onLayout: (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)) };
}

/** Keep at most ~6 x labels so they never collide. */
function thinLabels(data: readonly ChartPoint[], max = 6): string[] {
  if (data.length <= max) return data.map((d) => d.label);
  const step = Math.ceil(data.length / max);
  return data.map((d, i) => (i % step === 0 || i === data.length - 1 ? d.label : ''));
}

/** Round axis bounds so labels read cleanly. */
function niceRange(values: readonly number[]): { offset: number; max: number } {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.02, 1);
  const pad = span * 0.25;
  const step = span > 50 ? 10 : span > 10 ? 5 : 1;
  const offset = Math.max(0, Math.floor((lo - pad) / step) * step);
  const top = Math.ceil((hi + pad) / step) * step;
  return { offset, max: Math.max(step, top - offset) };
}

/**
 * Bar-chart top for `sections` evenly spaced labels on 1/2/5×10ⁿ steps, so
 * small counts read 2 · 4 · 6 rather than 3.3 · 6.7 · 10. Steps never go below
 * 1 because bar data here is counts, minutes, kcal or steps.
 */
export function niceBarMax(value: number, sections = 3): number {
  const raw = (Math.max(value, 1) * 1.1) / sections;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
  return Math.max(1, step) * sections;
}

function formatAxisNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 === 0 ? 0 : 1)}k`;
  return String(Math.round(n * 10) / 10);
}

function useAxisStyle() {
  const { colors } = useTheme();
  const text = { color: colors.textTertiary, fontFamily: FontFamily.medium, fontSize: 11 };
  return {
    colors,
    common: {
      yAxisThickness: 0,
      xAxisThickness: 1,
      xAxisColor: colors.border,
      rulesColor: colors.border,
      rulesType: 'solid' as const,
      yAxisTextStyle: text,
      xAxisLabelTextStyle: text,
      yAxisLabelWidth: Y_LABEL_WIDTH,
      noOfSections: 3,
      disableScroll: true,
    },
  };
}

export function BarChart({
  data,
  color = 'activity',
  height = 124,
  accessibilityLabel,
  target,
  highlight,
  unit,
  interactive = true,
}: {
  data: readonly ChartPoint[];
  color?: ColorToken;
  height?: number;
  accessibilityLabel: string;
  /** Optional dashed reference line (e.g. calorie target). */
  target?: number | null;
  /** Index of the bar to emphasise (today, this week); the others are dimmed. */
  highlight?: number;
  /** Optional unit shown in the tap-to-inspect tooltip pill. */
  unit?: string;
  interactive?: boolean;
}) {
  const { colors, common } = useAxisStyle();
  const { width, onLayout } = useWidth();
  const [selected, setSelected] = useState<number | null>(null);
  const plot = Math.max(0, width - Y_LABEL_WIDTH - 8);
  const slot = data.length ? plot / data.length : 0;
  const barWidth = Math.max(6, Math.min(22, slot * 0.52));

  const activeIdx = selected != null && selected < data.length ? selected : null;
  const fill = (i: number) => {
    if (activeIdx != null) return i === activeIdx ? colors[color] : `${colors[color]}40`;
    if (highlight == null || i === highlight) return colors[color];
    return `${colors[color]}55`;
  };

  const maxV = Math.max(1, target ?? 0, ...data.map((d) => d.value));
  const labels = thinLabels(data, 8);
  const inspected = activeIdx != null ? data[activeIdx] : null;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} onLayout={onLayout} style={styles.chartWrap}>
      {interactive && inspected ? (
        <View style={[styles.tooltipPill, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
          <View style={[styles.dot, { backgroundColor: colors[color] }]} />
          <AppText variant="caption" color="textSecondary">
            {inspected.detailLabel ?? inspected.label}
          </AppText>
          <AppText variant="caption" color="text" numeric>
            {Math.round(inspected.value).toLocaleString('en-US')}
            {unit ? ` ${unit}` : ''}
          </AppText>
        </View>
      ) : null}
      {width > 0 ? (
        <GBarChart
          {...common}
          data={data.map((d, i) => ({
            value: Math.max(0, d.value),
            label: labels[i],
            frontColor: fill(i),
            onPress: interactive ? () => setSelected((prev) => (prev === i ? null : i)) : undefined,
          }))}
          width={plot}
          height={height}
          barWidth={barWidth}
          spacing={Math.max(2, slot - barWidth)}
          initialSpacing={(slot - barWidth) / 2}
          endSpacing={0}
          barBorderTopLeftRadius={6}
          barBorderTopRightRadius={6}
          maxValue={niceBarMax(maxV, common.noOfSections)}
          formatYLabel={(l) => formatAxisNumber(Number(l))}
          hideRules
          showReferenceLine1={target != null && target > 0}
          referenceLine1Position={target ?? 0}
          referenceLine1Config={{ color: colors.textTertiary, dashWidth: 4, dashGap: 4, thickness: 1 }}
          isAnimated={false}
        />
      ) : (
        <View style={{ height: height + 24 }} />
      )}
    </View>
  );
}

export function LineChart({
  data,
  color = 'accent',
  height = 152,
  accessibilityLabel,
  unit,
  target,
  targetColor = 'gold',
  readings,
}: {
  data: readonly ChartPoint[];
  color?: ColorToken;
  height?: number;
  accessibilityLabel: string;
  unit?: string;
  target?: number | null;
  targetColor?: ColorToken;
  /** Raw values behind a smoothed line, one per `data` point: drawn as quiet dots. */
  readings?: readonly number[];
}) {
  const { colors, common } = useAxisStyle();
  const { width, onLayout } = useWidth();
  const plot = Math.max(0, width - Y_LABEL_WIDTH - 8);
  const values = data.map((d) => d.value);
  if (readings) values.push(...readings);
  if (target != null && target > 0) values.push(target);
  const range = values.length ? niceRange(values) : { offset: 0, max: 1 };
  const labels = thinLabels(data);
  const edge = 12;
  const spacing = data.length > 1 ? (plot - 2 * edge) / (data.length - 1) : 0;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} onLayout={onLayout}>
      {width > 0 && data.length > 0 ? (
        <GLineChart
          {...common}
          data={data.map((d, i) => ({
            value: d.value,
            label: labels[i],
            detailLabel: d.detailLabel ?? d.label,
          }))}
          width={plot}
          height={height}
          spacing={spacing}
          initialSpacing={data.length > 1 ? edge : plot / 2}
          endSpacing={edge}
          yAxisOffset={range.offset}
          maxValue={range.max}
          color={colors[color]}
          thickness={2.5}
          curved
          areaChart
          startFillColor={colors[color]}
          endFillColor={colors[color]}
          startOpacity={0.18}
          endOpacity={0}
          dataPointsColor={colors[color]}
          dataPointsRadius={3.5}
          hideDataPoints1={!!readings || data.length > 16}
          {...(readings
            ? {
                data2: readings.map((value) => ({ value })),
                color2: 'transparent',
                thickness2: 0,
                startOpacity2: 0,
                endOpacity2: 0,
                dataPointsColor2: colors.textTertiary,
                dataPointsRadius2: 2.5,
              }
            : {})}
          formatYLabel={(l) => String(Math.round(Number(l) * 10) / 10)}
          showReferenceLine1={target != null && target > 0}
          referenceLine1Position={target ?? 0}
          referenceLine1Config={{ color: colors[targetColor], dashWidth: 4, dashGap: 4, thickness: 1 }}
          pointerConfig={{
            pointerStripColor: colors.border,
            pointerStripWidth: 1,
            pointerColor: colors[color],
            radius: 5,
            pointerLabelWidth: 112,
            pointerLabelHeight: 42,
            activatePointersOnLongPress: false,
            autoAdjustPointerLabelPosition: true,
            pointerLabelComponent: (items: { value?: number; detailLabel?: string }[]) => {
              const item = items[0];
              if (!item || item.value == null) return null;
              return (
                <View style={[styles.pointerCard, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
                  <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                    {item.detailLabel ?? ''}
                  </AppText>
                  <AppText variant="bodyStrong" color="text" numeric numberOfLines={1}>
                    {Math.round(item.value * 10) / 10}
                    {unit ? ` ${unit}` : ''}
                  </AppText>
                </View>
              );
            },
          }}
          isAnimated={false}
        />
      ) : (
        <View style={{ height: height + 24 }} />
      )}
    </View>
  );
}

export interface Slice {
  label: string;
  value: number;
  color: ColorToken;
}

/** Donut with a legend (shares as %). */
export function DonutChart({
  slices,
  accessibilityLabel,
  size = 120,
}: {
  slices: readonly Slice[];
  accessibilityLabel: string;
  size?: number;
}) {
  const { colors } = useTheme();
  const total = slices.reduce((n, s) => n + Math.max(0, s.value), 0);
  return (
    <View style={styles.donut} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {total > 0 ? (
        <GPieChart
          donut
          radius={size / 2}
          innerRadius={size / 2 - 16}
          innerCircleColor={colors.background}
          data={slices.map((s) => ({ value: Math.max(0, s.value), color: colors[s.color] }))}
        />
      ) : (
        <View style={[styles.emptyDonut, { width: size, height: size, borderRadius: size / 2, borderColor: colors.border }]} />
      )}
      <View style={styles.legend}>
        {slices.map((s) => (
          <View key={s.label} style={styles.legendRow}>
            <View style={[styles.swatch, { backgroundColor: colors[s.color] }]} />
            <AppText variant="bodySecondary" style={styles.flex}>
              {s.label}
            </AppText>
            <AppText variant="bodyStrong" numeric>
              {total > 0 ? `${Math.round((Math.max(0, s.value) / total) * 100)}%` : '—'}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface MacroSegment {
  label: string;
  grams: number;
  color: ColorToken;
  /** Energy density; segment widths are shares of calories, not grams. */
  kcalPerGram: number;
}

export interface MacroExtra {
  label: string;
  grams: number;
  color: ColorToken;
}

/**
 * Horizontal stacked bar of where the day's calories came from, with a
 * gram + percentage legend. `extras` (e.g. fibre, already part of carbs) are
 * listed in the legend but never stacked, so nothing is counted twice.
 */
export function StackedMacroBar({
  segments,
  extras = [],
  accessibilityLabel,
  height = 10,
}: {
  segments: readonly MacroSegment[];
  extras?: readonly MacroExtra[];
  accessibilityLabel: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const energy = (s: MacroSegment) => Math.max(0, s.grams) * s.kcalPerGram;
  const total = segments.reduce((sum, s) => sum + energy(s), 0);

  return (
    <View style={styles.stackedWrap} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <View style={[styles.stackedTrack, { height, backgroundColor: colors.surfaceMuted }]}>
        {total > 0
          ? segments.map((s) =>
              energy(s) > 0 ? (
                <View key={s.label} style={{ flex: energy(s), height, backgroundColor: colors[s.color] }} />
              ) : null,
            )
          : null}
      </View>
      <View style={styles.stackedLegend}>
        {segments.map((s) => (
          <View key={s.label} style={styles.stackedLegendItem}>
            <View style={[styles.dot, { backgroundColor: colors[s.color] }]} />
            <AppText variant="caption" color="textSecondary">
              {s.label}
            </AppText>
            <AppText variant="caption" color="text" numeric>
              {Math.round(Math.max(0, s.grams))}g{total > 0 ? ` · ${Math.round((energy(s) / total) * 100)}%` : ''}
            </AppText>
          </View>
        ))}
        {extras.map((s) => (
          <View key={s.label} style={styles.stackedLegendItem}>
            <View style={[styles.dot, { backgroundColor: colors[s.color] }]} />
            <AppText variant="caption" color="textSecondary">
              {s.label}
            </AppText>
            <AppText variant="caption" color="text" numeric>
              {Math.round(Math.max(0, s.grams))}g
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface HorizontalBarItem {
  key: string;
  label: string;
  value: number;
  valueLabel: string;
  color: ColorToken;
  /** Identifies the row by shape instead of a colour dot. */
  icon?: IconName;
}

/** Clean horizontal bar comparison (e.g. meal-by-meal calorie timeline). */
export function HorizontalBarList({
  items,
  accessibilityLabel,
}: {
  items: readonly HorizontalBarItem[];
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const max = Math.max(1, ...items.map((i) => i.value));
  const total = items.reduce((s, i) => s + Math.max(0, i.value), 0);

  return (
    <View style={styles.hBarList} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      {items.map((item) => {
        const ratio = total > 0 ? Math.max(0, item.value) / max : 0;
        const pct = total > 0 ? Math.round((Math.max(0, item.value) / total) * 100) : 0;
        return (
          <View key={item.key} style={styles.hBarRow}>
            <View style={styles.hBarLabel}>
              {item.icon ? (
                <Icon name={item.icon} size={14} color="textSecondary" />
              ) : (
                <View style={[styles.dot, { backgroundColor: colors[item.color] }]} />
              )}
              <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                {item.label}
              </AppText>
            </View>
            <View style={[styles.hBarTrack, { backgroundColor: colors.surfaceMuted }]}>
              {ratio > 0 ? (
                <View
                  style={[
                    styles.hBarFill,
                    {
                      width: `${Math.max(4, Math.round(ratio * 100))}%`,
                      backgroundColor: colors[item.color],
                    },
                  ]}
                />
              ) : null}
            </View>
            <AppText variant="caption" color={item.value > 0 ? 'text' : 'textTertiary'} numeric style={styles.hBarVal}>
              {item.value > 0 ? `${item.valueLabel} · ${pct}%` : '—'}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

export interface HeatmapDay {
  localDate: string;
  /** 0 = none, 1 = light, 2 = moderate, 3 = high. */
  level: 0 | 1 | 2 | 3;
  summary: string;
}

const WEEKDAY_INITIALS_MON = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const WEEKDAY_INITIALS_SUN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

/**
 * Multi-week calendar consistency heatmap. Each column is one week (7 days),
 * tapping any cell reveals that day's real summary in a compact pill.
 */
export function ActivityHeatmap({
  days,
  startsOn = 1,
  today,
  accessibilityLabel,
}: {
  days: readonly HeatmapDay[];
  startsOn?: 0 | 1;
  today: string;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState<HeatmapDay | null>(null);

  const weeks = useMemo(() => {
    const out: HeatmapDay[][] = [];
    for (let i = 0; i < days.length; i += 7) {
      out.push(days.slice(i, i + 7));
    }
    return out;
  }, [days]);

  const rowLabels = startsOn === 1 ? WEEKDAY_INITIALS_MON : WEEKDAY_INITIALS_SUN;
  // One hue, stepped in opacity, so the levels are clearly ordered.
  const levelColor = (level: 0 | 1 | 2 | 3) => {
    if (level === 0) return colors.surfaceMuted;
    if (level === 1) return `${colors.activity}4D`;
    if (level === 2) return `${colors.activity}99`;
    return colors.activity;
  };

  return (
    <View style={styles.heatmapWrap} accessible accessibilityLabel={accessibilityLabel}>
      <View style={styles.heatmapGridRow}>
        <View style={styles.heatmapDaysCol}>
          {rowLabels.map((lbl, idx) => (
            <View key={idx} style={styles.heatmapDayLabel}>
              <AppText variant="caption" color="textTertiary" style={styles.heatmapDayText}>
                {idx % 2 === 0 ? lbl : ''}
              </AppText>
            </View>
          ))}
        </View>
        <View style={styles.heatmapWeeks}>
          {weeks.map((week, wIdx) => (
            <View key={wIdx} style={styles.heatmapCol}>
              {week.map((day) => {
                const isFuture = day.localDate > today;
                const isSelected = selected?.localDate === day.localDate;
                return (
                  <Pressable
                    key={day.localDate}
                    disabled={isFuture}
                    accessibilityRole="button"
                    accessibilityLabel={`${day.localDate}: ${day.summary}`}
                    onPress={() => setSelected((prev) => (prev?.localDate === day.localDate ? null : day))}
                    style={[
                      styles.heatmapCell,
                      {
                        backgroundColor: isFuture ? 'transparent' : levelColor(day.level),
                        borderColor: isSelected ? colors.coral : isFuture ? colors.border : 'transparent',
                        borderWidth: isSelected ? 1.5 : isFuture ? StyleSheet.hairlineWidth : 0,
                        opacity: isFuture ? 0.35 : 1,
                      },
                    ]}
                  />
                );
              })}
            </View>
          ))}
        </View>
      </View>

      <View style={styles.heatmapFooter}>
        {selected ? (
          <AppText variant="caption" color="text" numberOfLines={1} style={styles.flex}>
            {selected.summary}
          </AppText>
        ) : (
          <AppText variant="caption" color="textTertiary" style={styles.flex}>
            Tap a day to inspect
          </AppText>
        )}
        <View style={styles.heatmapLegend}>
          <AppText variant="caption" color="textTertiary">
            Less
          </AppText>
          {([0, 1, 2, 3] as const).map((lvl) => (
            <View key={lvl} style={[styles.heatmapLegendCell, { backgroundColor: levelColor(lvl) }]} />
          ))}
          <AppText variant="caption" color="textTertiary">
            More
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chartWrap: { gap: Space.sm },
  tooltipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Space.xs,
    paddingHorizontal: Space.sm,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pointerCard: {
    paddingHorizontal: Space.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
    gap: 1,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  donut: { flexDirection: 'row', alignItems: 'center', gap: Space.xl },
  emptyDonut: { borderWidth: 16 },
  legend: { flex: 1, gap: Space.sm },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  swatch: { width: 10, height: 10, borderRadius: 5 },
  stackedWrap: { gap: Space.sm },
  stackedTrack: {
    flexDirection: 'row',
    borderRadius: Radius.pill,
    overflow: 'hidden',
    gap: 2,
  },
  stackedLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.md,
  },
  stackedLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
  },
  hBarList: { gap: Space.sm },
  hBarRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  hBarLabel: { width: 78, flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  hBarTrack: { flex: 1, height: 8, borderRadius: Radius.pill, overflow: 'hidden' },
  hBarFill: { height: '100%', borderRadius: Radius.pill },
  hBarVal: { width: 88, textAlign: 'right' },
  heatmapWrap: { gap: Space.md },
  heatmapGridRow: { flexDirection: 'row', gap: Space.xs },
  heatmapDaysCol: { gap: 4, justifyContent: 'space-between' },
  heatmapDayLabel: { height: 14, justifyContent: 'center' },
  heatmapDayText: { fontSize: 10, lineHeight: 12 },
  heatmapWeeks: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  heatmapCol: { flex: 1, gap: 4 },
  heatmapCell: { width: '100%', aspectRatio: 1, borderRadius: 3 },
  heatmapFooter: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  heatmapLegend: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  heatmapLegendCell: { width: 10, height: 10, borderRadius: 2 },
});
