import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, Surface } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

import { useOptionalLiveTracking } from './live-tracking';
import { formatClock, formatKm, KIND_LABEL, movingMs } from './session';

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

  return (
    <Surface style={styles.card}>
      <View style={styles.head}>
        <Icon name="map-marker-path" size={20} color="coral" />
        <AppText variant="bodyStrong" style={styles.flex}>
          Track a walk or run
        </AppText>
      </View>
      <AppText variant="bodySecondary">Live time, distance, pace and steps — keeps recording with the screen off.</AppText>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button label="Walk" icon="walk" variant="secondary" onPress={() => router.push('/track')} fullWidth />
        </View>
        <View style={styles.flex}>
          <Button
            label="Run"
            icon="run"
            variant="secondary"
            onPress={() => router.push({ pathname: '/track', params: { kind: 'run' } })}
            fullWidth
          />
        </View>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  row: { flexDirection: 'row', gap: Space.md },
  live: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
