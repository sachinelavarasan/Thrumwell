import type { MoveKind, MoveSession, RecentMoves } from '@thrumwell/db';
import { paceMinPerKm } from '@thrumwell/nutrition-core';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, GrowBar, Icon, Reveal, SectionHeader, Surface } from '@/components/ui';
import { dateLabel } from '@/features/food/format';
import { shortDate } from '@/features/progress/format';
import { RouteMap } from '@/features/tracking/route-map';
import { formatDuration, formatPace } from '@/features/workouts/format';
import { useWorkoutRoute } from '@/features/workouts/queries';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { fastestSplit, kmSplits, type Split } from './splits';

const NOUN: Record<MoveKind, string> = { run: 'run', walk: 'walk' };
const km = (n: number) => String(Math.round(n * 100) / 100);
const pace = (minPerKm: number) => formatPace(minPerKm)!.replace(' /km', '');

/** Hand-logged workouts can carry a placeholder time, so only measured ones name the time of day. */
const measured = (s: MoveSession) => s.source !== 'manual';

export function moveTitle(s: MoveSession, kind: MoveKind): string {
  if (s.title) return s.title;
  if (!measured(s)) return kind === 'run' ? 'Run' : 'Walk';
  const h = new Date(s.startedAt).getHours();
  const part = h < 4 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night';
  return `${part} ${NOUN[kind]}`;
}

/**
 * Steps of a tracked session. They are kept only in the note the app writes
 * itself ("Tracked live · 4,950 steps (Health Connect)"), which can't be edited.
 */
export function trackedSteps(s: Pick<MoveSession, 'source' | 'notes'>): { steps: string; partial: boolean } | null {
  if (s.source !== 'tracked') return null;
  const m = /^Tracked live · ([\d,]+) steps( \(while the app was open\))?/.exec(s.notes ?? '');
  return m ? { steps: m[1]!, partial: !!m[2] } : null;
}

/** The latest walk or run: its route when it was tracked, then distance, time and pace. */
export function LastMove({ moves, today, onOpen }: { moves: RecentMoves; today: string; onOpen: (id: string) => void }) {
  const { colors } = useTheme();
  const s = moves.sessions[0]!;
  const route = useWorkoutRoute(s.workoutId, s.source === 'tracked').data;
  const splits = route ? kmSplits(route, s.distanceKm) : null;
  const p = formatPace(paceMinPerKm(s.durationMin ?? 0, s.distanceKm));
  const time = measured(s)
    ? `, ${new Date(s.startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
    : '';
  const title = moveTitle(s, moves.kind);
  const walked = trackedSteps(s);
  const when = `${dateLabel(s.localDate, today)}${time}`;
  return (
    <>
      <Reveal index={1}>
        <SectionHeader title={`Last ${NOUN[moves.kind]}`} />
        <Surface style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${when}${moves.longestYet ? `, your longest ${NOUN[moves.kind]} yet` : ''}`}
            accessibilityHint="Opens the workout"
            onPress={() => onOpen(s.workoutId)}
            style={({ pressed }) => [styles.head, { opacity: pressed ? 0.7 : 1 }]}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {title}
              </AppText>
              <AppText variant="bodySecondary">{when}</AppText>
            </View>
            {moves.longestYet ? (
              <View style={[styles.pill, { backgroundColor: colors.goldMuted }]}>
                <AppText variant="caption" color="gold">
                  Longest yet
                </AppText>
              </View>
            ) : null}
            <Icon name="chevron-right" color="textTertiary" />
          </Pressable>
          {route ? <RouteMap route={route} height={190} /> : null}
          <View style={styles.row}>
            <Fact label="Distance" value={km(s.distanceKm)} unit="km" />
            <Fact label="Time" value={formatDuration(s.durationMin)} />
            <Fact label="Pace" value={p ? p.replace(' /km', '') : '—'} {...(p ? { unit: '/km' } : {})} />
            {walked ? <Fact label="Steps" value={walked.steps} /> : null}
          </View>
          {walked?.partial ? <AppText variant="caption">Steps were counted only while the app was open.</AppText> : null}
        </Surface>
      </Reveal>
      {splits ? <Splits splits={splits} /> : null}
    </>
  );
}

export function Fact({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={styles.flex} accessible accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}>
      <AppText variant="caption">{label}</AppText>
      <View style={styles.value}>
        <AppText variant="h2" numeric numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </AppText>
        {unit ? <AppText variant="caption">{unit}</AppText> : null}
      </View>
    </View>
  );
}

/** Bars share a zero start, so their lengths compare speeds truthfully. */
function Splits({ splits }: { splits: readonly Split[] }) {
  const { colors } = useTheme();
  const quickest = Math.min(...splits.map((s) => s.paceMinPerKm));
  const best = fastestSplit(splits);
  return (
    <Reveal index={2}>
      <SectionHeader title="Pace by kilometre" />
      <Surface style={styles.tight}>
        {splits.map((s) => (
          <View
            key={s.label}
            style={styles.split}
            accessible
            accessibilityLabel={`${s.full ? `Kilometre ${s.label}` : `Last ${s.label} km`}: ${pace(s.paceMinPerKm)} per kilometre`}>
            <AppText variant="bodySecondary" numeric style={styles.splitLabel}>
              {s.label}
            </AppText>
            <View style={styles.flex}>
              <GrowBar
                axis="width"
                size={quickest / s.paceMinPerKm}
                style={[styles.splitBar, { backgroundColor: s === best ? colors.distance : `${colors.distance}80` }]}
              />
            </View>
            <AppText variant="bodyStrong" numeric style={styles.splitPace}>
              {pace(s.paceMinPerKm)}
            </AppText>
          </View>
        ))}
        <AppText variant="caption">
          Longer bars are faster. Your fastest was kilometre {best.label}, at {pace(best.paceMinPerKm)} /km.
        </AppText>
      </Surface>
    </Reveal>
  );
}

const PLOT = 104;

/** Distance of the last few walks or runs, oldest first. Needs two to compare. */
export function DistanceTrend({ moves }: { moves: RecentMoves }) {
  const { colors } = useTheme();
  if (moves.sessions.length < 2) return null;
  const rows = [...moves.sessions].reverse();
  const max = Math.max(...rows.map((r) => r.distanceKm));
  const noun = NOUN[moves.kind];
  return (
    <View>
      <SectionHeader title={moves.kind === 'run' ? 'Run distance' : 'Walk distance'} />
      <Surface style={styles.tight}>
        <AppText variant="bodySecondary">
          Last {rows.length} {noun}s, km
        </AppText>
        <View
          style={styles.bars}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Last ${rows.length} ${noun}s: ${rows.map((r) => `${shortDate(r.localDate)} ${km(r.distanceKm)} km`).join(', ')}`}>
          {rows.map((r, i) => {
            const latest = i === rows.length - 1;
            return (
              <View key={r.workoutId} style={styles.barCol}>
                <AppText variant="caption" color={latest ? 'text' : 'textSecondary'} numeric>
                  {(Math.round(r.distanceKm * 10) / 10).toFixed(1)}
                </AppText>
                <GrowBar
                  size={Math.max(4, (r.distanceKm / max) * PLOT)}
                  style={[styles.bar, { backgroundColor: latest ? colors.distance : `${colors.distance}73` }]}
                />
                <AppText variant="caption" color={latest ? 'text' : 'textTertiary'} numberOfLines={1} style={styles.date}>
                  {shortDate(r.localDate)}
                </AppText>
              </View>
            );
          })}
        </View>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.lg },
  tight: { gap: Space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: 48 },
  pill: { borderRadius: Radius.pill, paddingHorizontal: Space.md, paddingVertical: Space.xs },
  row: { flexDirection: 'row', gap: Space.sm },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  split: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  splitLabel: { width: 28 },
  splitBar: { height: 10, borderRadius: Radius.pill },
  splitPace: { width: 48, textAlign: 'right' },
  bars: { flexDirection: 'row', alignItems: 'flex-end' },
  barCol: { flex: 1, alignItems: 'center', gap: Space.xs },
  bar: { width: 26, borderRadius: Space.xs + 2 },
  date: { fontSize: 11 },
});
