import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, Surface } from '@/components/ui';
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

  return <TrackStart />;
}

/** Nothing running: one tap starts a walk or a run straight away. */
function TrackStart() {
  const start = (kind: TrackKind) => router.push({ pathname: '/track', params: { kind, start: '1' } });
  return (
    <View style={styles.start}>
      <View style={styles.buttons}>
        <View style={styles.button}>
          <Button label="Start walk" icon="walk" onPress={() => start('walk')} fullWidth />
        </View>
        <View style={styles.button}>
          <Button label="Start run" icon="run" variant="secondary" onPress={() => start('run')} fullWidth />
        </View>
      </View>
      <AppText variant="bodySecondary">GPS route, distance and pace. Works offline and with the screen off.</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  start: { gap: Space.md },
  // One above the other when large text leaves no room side by side.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  button: { flexGrow: 1, flexBasis: 150 },
  live: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
