import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ConfirmationDialog, ErrorState, Icon, SegmentedControl, Surface } from '@/components/ui';
import { useRepositories } from '@/database/context';
import { useHealthOwnership } from '@/database/profiles-context';
import { useSettings } from '@/features/settings/use-settings';
import { BatteryTip } from '@/features/tracking/battery-tip';
import { TrackingError } from '@/features/tracking/controller';
import { useLiveTracking, type FinishedSession } from '@/features/tracking/live-tracking';
import { RouteMap } from '@/features/tracking/route-map';
import {
  formatClock,
  formatKm,
  formatPace,
  intensityFor,
  KIND_LABEL,
  MIN_SAVE_MS,
  movingMs,
  paceSecPerKm,
  type TrackKind,
} from '@/features/tracking/session';
import { useSaveCardio } from '@/features/workouts/queries';
import { healthBetween } from '@/services/health/health-connect';
import { countsInBackground } from '@/services/step-counter';
import { goBackOr } from '@/lib/navigation';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const KIND_OPTIONS = [
  { value: 'walk', label: 'Walk' },
  { value: 'run', label: 'Run' },
] as const satisfies readonly { value: TrackKind; label: string }[];

const MET_KEY: Record<TrackKind, string> = { walk: 'walking', run: 'running' };
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

interface Saved {
  workoutId: string;
  finished: FinishedSession;
  steps: number | null;
  stepsSource: 'health' | 'sensor' | null;
  avgHeartRate: number | null;
}

export default function TrackScreen() {
  const live = useLiveTracking();
  const params = useLocalSearchParams<{ kind?: string; start?: string }>();
  const [kind, setKind] = useState<TrackKind>(params.kind === 'run' ? 'run' : 'walk');
  const [error, setError] = useState<TrackingError | null>(null);
  const [starting, setStarting] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  // Lives here because the live view unmounts as soon as its session ends.
  const [notice, setNotice] = useState<string | null>(null);

  const start = async () => {
    setError(null);
    setNotice(null);
    setStarting(true);
    try {
      await live.start(kind);
    } catch (e) {
      setError(e instanceof TrackingError ? e : new TrackingError('start_failed', 'Couldn’t start tracking.'));
    } finally {
      setStarting(false);
    }
  };

  // "Start walk/run" on the Activity tab opens this screen ready to go: start once, here,
  // so permission prompts and errors show where the user can act on them.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (params.start !== '1' || autoStarted.current || live.session || live.otherAccountSession) return;
    autoStarted.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, [params.start]);

  return (
    <ScreenContainer ripple>
      <StackHeader
        title={live.session ? `${KIND_LABEL[live.session.kind]} in progress` : saved ? 'Saved' : 'Track a walk or run'}
      />
      {saved ? (
        <SavedSummary saved={saved} />
      ) : live.session ? (
        <LiveView onSaved={setSaved} onEnded={setNotice} />
      ) : (
        <>
          <AppText variant="bodySecondary">
            GPS records your time, distance and pace — it keeps going with the screen off, and a notification shows while
            tracking.{' '}
            {countsInBackground
              ? 'Steps are counted the whole way.'
              : 'Steps are counted while Thrumwell is open; with Health Connect, the whole session’s steps are added when you finish.'}{' '}
            Sessions of at least a minute are saved.
          </AppText>
          {notice ? (
            <AppText variant="bodySecondary" color="warning" accessibilityLiveRegion="polite">
              {notice}
            </AppText>
          ) : null}
          {live.otherAccountSession ? (
            <Surface muted style={styles.card}>
              <AppText variant="bodyStrong">Another profile is tracking</AppText>
              <AppText variant="bodySecondary">Finish or discard it from that profile first.</AppText>
            </Surface>
          ) : (
            <>
              <BatteryTip />
              <SegmentedControl accessibilityLabel="Activity" value={kind} options={KIND_OPTIONS} onChange={setKind} />
              {error ? <ErrorState title="Can’t start tracking" message={error.message} /> : null}
              {error?.kind === 'location_blocked' ? (
                <Button label="Open settings" variant="secondary" onPress={() => void Linking.openSettings()} fullWidth />
              ) : null}
              <Button
                label={`Start ${KIND_LABEL[kind].toLowerCase()}`}
                icon={kind === 'run' ? 'run' : 'walk'}
                onPress={() => void start()}
                loading={starting}
                fullWidth
              />
            </>
          )}
        </>
      )}
    </ScreenContainer>
  );
}

function LiveView({ onSaved, onEnded }: { onSaved: (s: Saved) => void; onEnded: (message: string) => void }) {
  const { colors } = useTheme();
  const live = useLiveTracking();
  const repos = useRepositories();
  const settings = useSettings();
  const { isOwner } = useHealthOwnership();
  const saveCardio = useSaveCardio();
  const [confirm, setConfirm] = useState<'finish' | 'discard' | null>(null);
  // Moving time measured when Finish was pressed (the on-screen clock only ticks once a second).
  const [finishMs, setFinishMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const s = live.session!;
  const ms = movingMs(s, live.interrupted ? Math.max(s.lastSeenAt ?? s.last?.t ?? s.startedAt, s.startedAt) : live.now);
  const pace = paceSecPerKm(s.distanceM, ms);
  const paused = s.status === 'paused';
  const lost = !live.interrupted && live.gpsLost;
  const waitingGps = !paused && !live.interrupted && !lost && s.fixes === 0;
  const status = live.interrupted
    ? 'Stopped'
    : paused
      ? 'Paused'
      : lost
        ? 'No GPS signal'
        : waitingGps
          ? 'Finding GPS…'
          : 'Recording';
  const statusColor = live.interrupted ? 'warning' : paused ? 'textSecondary' : lost || waitingGps ? 'warning' : 'coral';
  // Under a minute nothing would be saved: say so up front, and make the main button a discard.
  const tooShort = ms < MIN_SAVE_MS;

  const finish = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const f = await live.finish();
      if (!f) return;
      if (f.movingMs < MIN_SAVE_MS) {
        onEnded(`Only ${formatClock(f.movingMs)} was recorded — sessions under a minute aren’t saved.`);
        await live.discard();
        return;
      }
      const minutes = Math.max(1, Math.round(f.movingMs / 60_000));
      let steps: number | null = f.sensorSteps > 0 ? f.sensorSteps : null;
      let stepsSource: Saved['stepsSource'] = steps != null ? 'sensor' : null;
      let avgHeartRate: number | null = null;
      if (settings.data?.healthConnectEnabled && isOwner) {
        const hc = await healthBetween(f.startedAt, f.endedAt);
        if (hc.steps != null && hc.steps > (steps ?? 0)) {
          steps = hc.steps;
          stepsSource = 'health';
        }
        avgHeartRate = hc.avgHeartRate;
      }
      const exercise = repos.exercises.list({ kind: 'cardio' }).find((e) => e.metKey === MET_KEY[f.kind] && !e.isCustom);
      if (!exercise) throw new Error('missing exercise');
      const km = f.distanceM / 1000;
      const kmh = minutes > 0 ? km / (minutes / 60) : 0;
      const workoutId = await saveCardio.mutateAsync({
        tracked: true,
        route: f.route,
        input: {
          startedAt: f.startedAt,
          exerciseId: exercise.id,
          intensity: intensityFor(f.kind, kmh),
          durationMin: minutes,
          distanceKm: km >= 0.01 ? Math.round(km * 100) / 100 : null,
          avgHeartRate,
          notes:
            steps != null
              ? `Tracked live · ${fmt(steps)} steps${stepsSource === 'health' ? ' (Health Connect)' : f.screenOffSteps ? '' : ' (while the app was open)'}`
              : 'Tracked live',
          bodyweightKg: repos.profile.currentWeightKg() ?? repos.settings.get('defaultBodyweightKg'),
        },
      });
      live.clear();
      onSaved({ workoutId, finished: f, steps, stepsSource, avgHeartRate });
    } catch (e) {
      if (__DEV__) console.warn('track save failed', e);
      setSaveError('Couldn’t save this session. It’s kept — try Finish again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {live.interrupted ? (
        <Surface muted style={styles.card} accessibilityRole="alert">
          <AppText variant="bodyStrong" color="warning">
            Tracking stopped
          </AppText>
          <AppText variant="bodySecondary">
            Android closed Thrumwell, so GPS stopped. Save what was recorded up to then, or discard it.
          </AppText>
        </Surface>
      ) : null}

      {lost ? (
        <Surface muted style={styles.card} accessibilityRole="alert">
          <AppText variant="bodyStrong" color="warning">
            GPS signal lost
          </AppText>
          <AppText variant="bodySecondary">
            Check that location is on. Time keeps counting; distance picks up again when the signal returns. Pause if you’ve
            stopped.
          </AppText>
          <Button
            label="Location settings"
            variant="secondary"
            onPress={() =>
              void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => Linking.openSettings())
            }
            fullWidth
          />
        </Surface>
      ) : null}

      <View style={styles.hero} accessible accessibilityLabel={`${status}. Moving time ${formatClock(ms)}`}>
        <View style={[styles.statusPill, { backgroundColor: colors.surface }]}>
          <View style={[styles.dot, { backgroundColor: colors[statusColor] }]} />
          <AppText variant="caption" color={statusColor}>
            {status}
          </AppText>
        </View>
        <AppText variant="hero" numeric style={styles.clock}>
          {formatClock(ms)}
        </AppText>
        <AppText variant="caption">moving time</AppText>
        {tooShort ? (
          <AppText variant="caption" color="warning" numeric>
            Saves after {formatClock(MIN_SAVE_MS)} · {formatClock(MIN_SAVE_MS - ms)} to go
          </AppText>
        ) : null}
      </View>

      <View style={styles.stats}>
        <Stat label="Distance" value={formatKm(s.distanceM)} unit="km" icon="map-marker-distance" color="distance" />
        <Stat label="Pace" value={formatPace(pace)} unit="/km" icon="speedometer" color="coral" />
        <Stat
          label="Steps"
          value={live.steps > 0 ? fmt(live.steps) : '—'}
          icon="shoe-print"
          color="activity"
          hint={live.countingSteps ? undefined : paused ? 'paused' : 'while app is open'}
        />
      </View>

      {saveError ? <ErrorState title="Not saved" message={saveError} /> : null}

      <View style={styles.actions}>
        {!live.interrupted ? (
          <View style={styles.flex}>
            <Button
              label={paused ? 'Resume' : 'Pause'}
              icon={paused ? 'play' : 'pause'}
              variant="secondary"
              onPress={paused ? live.resumeNow : live.pauseNow}
              disabled={saving}
              fullWidth
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={tooShort ? 'Discard' : live.interrupted ? 'Save' : 'Finish'}
            icon={tooShort ? 'close' : 'flag-checkered'}
            variant={tooShort ? 'secondary' : 'primary'}
            onPress={() => {
              setFinishMs(movingMs(s, live.interrupted ? (s.lastSeenAt ?? s.last?.t ?? Date.now()) : Date.now()));
              setConfirm('finish');
            }}
            loading={saving}
            fullWidth
          />
        </View>
      </View>
      {!tooShort ? (
        <Button label="Discard" variant="ghost" onPress={() => setConfirm('discard')} disabled={saving} fullWidth />
      ) : null}

      <AppText variant="caption" color="textTertiary">
        Distance and pace come from GPS (weak fixes and jumps are ignored). Burned calories are a MET-based estimate from your
        pace and aren’t added to your food budget.
      </AppText>

      <ConfirmationDialog
        visible={confirm === 'finish' && finishMs >= MIN_SAVE_MS}
        title={`Finish this ${KIND_LABEL[s.kind].toLowerCase()}?`}
        message="It’s saved as a cardio workout with its time, distance and steps."
        confirmLabel="Finish and save"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void finish();
        }}
      />
      <ConfirmationDialog
        visible={confirm === 'finish' && finishMs < MIN_SAVE_MS}
        title="Too short to save"
        message={
          live.interrupted
            ? `Only ${formatClock(finishMs)} was recorded before tracking stopped — sessions under a minute aren’t saved.`
            : `Only ${formatClock(finishMs)} recorded so far — sessions under a minute aren’t saved. Keep going, or discard it.`
        }
        confirmLabel="Discard"
        cancelLabel={live.interrupted ? 'Cancel' : 'Keep going'}
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void live.discard();
        }}
      />
      <ConfirmationDialog
        visible={confirm === 'discard'}
        title="Discard this session?"
        message="Nothing from it is saved."
        confirmLabel="Discard"
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void live.discard();
        }}
      />
    </>
  );
}

function Stat({
  label,
  value,
  unit,
  icon,
  color,
  hint,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: 'map-marker-distance' | 'speedometer' | 'shoe-print';
  color: 'distance' | 'coral' | 'activity';
  hint?: string;
}) {
  return (
    <View
      style={styles.stat}
      accessible
      accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}${hint ? `, ${hint}` : ''}`}>
      <View style={styles.statHead}>
        <Icon name={icon} size={14} color={color} />
        <AppText variant="caption">{label}</AppText>
      </View>
      <View style={styles.statValue}>
        <AppText variant="metric" numeric>
          {value}
        </AppText>
        {unit && value !== '—' ? <AppText variant="caption">{unit}</AppText> : null}
      </View>
      {hint ? (
        <AppText variant="caption" color="textTertiary">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

function SavedSummary({ saved }: { saved: Saved }) {
  const { finished: f } = saved;
  const pace = paceSecPerKm(f.distanceM, f.movingMs);
  return (
    <Surface style={styles.card}>
      <View style={styles.statHead}>
        <Icon name="check-circle" color="positive" />
        <AppText variant="h3">{KIND_LABEL[f.kind]} saved</AppText>
      </View>
      <AppText variant="body" numeric>
        {formatClock(f.movingMs)} · {formatKm(f.distanceM)} km{pace != null ? ` · ${formatPace(pace)} /km` : ''}
        {saved.steps != null ? ` · ${fmt(saved.steps)} steps` : ''}
        {saved.avgHeartRate != null ? ` · avg ${saved.avgHeartRate} bpm` : ''}
      </AppText>
      {f.route.flat().length >= 2 ? <RouteMap route={f.route} height={200} /> : null}
      {saved.stepsSource === 'sensor' && !f.screenOffSteps ? (
        <AppText variant="caption">
          Steps were counted while Thrumwell was open. Connect Health Connect to include screen-off steps.
        </AppText>
      ) : null}
      <Button
        label="View workout"
        variant="secondary"
        onPress={() => router.replace({ pathname: '/workout/[workoutId]', params: { workoutId: saved.workoutId } })}
        fullWidth
      />
      <Button label="Done" onPress={() => goBackOr('/')} fullWidth />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  hero: { alignItems: 'center', gap: Space.xs, paddingVertical: Space.xl },
  clock: { fontSize: 72, lineHeight: 78 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    marginBottom: Space.sm,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stats: { flexDirection: 'row', gap: Space.lg },
  stat: { flex: 1, gap: Space.xs },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  statValue: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  actions: { flexDirection: 'row', gap: Space.md },
});
