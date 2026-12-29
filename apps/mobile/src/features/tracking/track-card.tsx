import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, SegmentedControl, Surface } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

import { useOptionalLiveTracking } from './live-tracking';
import { formatClock, formatKm, KIND_LABEL, movingMs, type TrackKind } from './session';

/** Activity tab entry: start a walk/run, or return to the one in progress. */
export function TrackCard() {
  const { colors } = useTheme();
  const live = useOptionalLiveTracking();
  const s = live?.session;

  if (live && s) {
    const ms = movingMs(s, live.now);
    const state = live.interrupted
      ? 'Stopped — tap to save'
      : s.status === 'paused'
        ? 'Paused'
        : live.gpsLost
          ? 'No GPS signal'
          : 'Recording';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${KIND_LABEL[s.kind]} in progress, ${state}, ${formatClock(ms)}, ${formatKm(s.distanceM)} kilometres. Open`}
        onPress={() => router.push('/track')}
        style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        <Surface style={styles.live}>
          <View
            style={[
              styles.dot,
              {
                backgroundColor:
                  live.interrupted || live.gpsLost ? colors.warning : s.status === 'paused' ? colors.textSecondary : colors.coral,
              },
            ]}
          />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">
              {KIND_LABEL[s.kind]} · {state}
            </AppText>
            <AppText variant="caption" numeric>
              {formatClock(ms)} · {formatKm(s.distanceM)} km
              {live.steps > 0 ? ` · ${live.steps.toLocaleString('en-US')} steps` : ''}
            </AppText>
          </View>
          <Icon name="chevron-right" color="textTertiary" />
        </Surface>
      </Pressable>
    );
  }

  return <TrackHero />;
}

const KINDS = [
  { value: 'walk', label: 'Walk' },
  { value: 'run', label: 'Run' },
] as const;

/** Idle state: pick walk or run and start straight away. */
function TrackHero() {
  const { colors } = useTheme();
  const [kind, setKind] = useState<TrackKind>('walk');
  const noun = KIND_LABEL[kind].toLowerCase();
  return (
    <Surface style={[styles.card, { backgroundColor: colors.accentMuted }]}>
      <View style={styles.head}>
        <Icon name="map-marker-path" size={18} color="accent" />
        <AppText variant="label" color="accent" style={styles.flex}>
          Live tracking
        </AppText>
      </View>
      <AppText variant="h1">Ready for a {noun}?</AppText>
      <SegmentedControl accessibilityLabel="Walk or run" value={kind} options={KINDS} onChange={setKind} />
      <Button
        label={`Start ${noun}`}
        icon={kind === 'run' ? 'run' : 'walk'}
        onPress={() => router.push({ pathname: '/track', params: { kind, start: '1' } })}
        fullWidth
      />
      <AppText variant="caption" color="textSecondary">
        GPS route, distance and pace. Works offline and with the screen off.
      </AppText>
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.lg, padding: Space.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  live: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
