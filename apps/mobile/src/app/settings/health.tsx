import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ConfirmationDialog, ErrorState, Icon, LoadingState, Surface } from '@/components/ui';
import { useHealthOwnership } from '@/database/profiles-context';
import {
  useConnectHealth,
  useDisconnectHealth,
  useHealthStatus,
  useHealthSummary,
  useHealthSync,
  useRemoveImportedHealthData,
} from '@/features/health/queries';
import { syncedAgo } from '@/features/health/format';
import { useSettings } from '@/features/settings/use-settings';
import {
  HEALTH_RECORD_LABELS,
  HEALTH_RECORD_TYPES,
  HealthError,
  openHealthConnect,
  type HealthSyncResult,
} from '@/services/health/health-connect';
import { Space } from '@/theme/tokens';

const STORE_URL = 'market://details?id=com.google.android.apps.healthdata';

function describe(r: HealthSyncResult): string {
  const parts = [`${r.days} days of activity`];
  if (r.created) parts.push(`${r.created} new workout${r.created === 1 ? '' : 's'}`);
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.duplicates)
    parts.push(r.duplicates === 1 ? '1 matched to a workout you logged' : `${r.duplicates} matched to workouts you logged`);
  if (r.removed) parts.push(`${r.removed} removed`);
  return `Imported ${parts.join(', ')}.`;
}

const errorText = (e: unknown) => (e instanceof HealthError ? e.message : 'Something went wrong. Try again.');

export default function HealthSettingsScreen() {
  const status = useHealthStatus();
  const settings = useSettings();
  const summary = useHealthSummary();
  const connect = useConnectHealth();
  const sync = useHealthSync();
  const disconnect = useDisconnectHealth();
  const remove = useRemoveImportedHealthData();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmMove, setConfirmMove] = useState(false);
  const { isOwner, owner } = useHealthOwnership();
  // Health Connect is phone-wide: another account already imports it.
  const elsewhere = !isOwner && owner ? owner : null;

  const enabled = settings.data?.healthConnectEnabled ?? false;
  const lastResult = sync.data ?? connect.data?.synced ?? null;

  return (
    <ScreenContainer>
      <StackHeader title="Health Connect" />
      <AppText variant="bodySecondary">
        Import steps, distance, active energy and workouts recorded by your phone, watch or other apps. Thrumwell only reads;
        nothing is written back, and imported data stays on this phone.
      </AppText>

      {status.isError ? (
        <ErrorState
          title="Couldn’t reach Health Connect"
          message={errorText(status.error)}
          onRetry={() => void status.refetch()}
        />
      ) : !status.data || !settings.data ? (
        <LoadingState />
      ) : status.data.availability !== 'available' ? (
        <Surface muted style={styles.card}>
          <AppText variant="bodyStrong">
            {status.data.availability === 'update_required' ? 'Health Connect needs an update' : 'Health Connect isn’t available'}
          </AppText>
          <AppText variant="bodySecondary">
            {status.data.availability === 'update_required'
              ? 'Update Health Connect from the Play Store, then come back.'
              : 'It’s built into Android 14 and later. On Android 8–13, install it from the Play Store.'}
          </AppText>
          <Button label="Open Play Store" variant="secondary" onPress={() => void Linking.openURL(STORE_URL)} />
        </Surface>
      ) : !enabled ? (
        <Surface style={styles.card}>
          <AppText variant="h3">What Thrumwell can read</AppText>
          {HEALTH_RECORD_TYPES.map((t) => (
            <View key={t} style={styles.row}>
              <Icon name="check" size={18} color="accent" />
              <AppText variant="body">{HEALTH_RECORD_LABELS[t]}</AppText>
            </View>
          ))}
          <AppText variant="caption">
            You choose which of these to allow. Workouts already logged in Thrumwell are matched so they aren’t counted twice, and
            active energy is shown separately — it’s never added to your calorie budget.
          </AppText>
          {elsewhere ? (
            <AppText variant="bodySecondary" color="warning">
              {elsewhere.name} imports Health Connect on this phone right now. Connecting here moves importing to this account;
              {` ${elsewhere.name}`} keeps what it already imported.
            </AppText>
          ) : null}
          {connect.data && connect.data.granted.size === 0 ? (
            <AppText variant="bodySecondary" color="negative">
              No permissions were allowed, so nothing will be imported.
            </AppText>
          ) : null}
          {connect.isError ? <ErrorState title="Couldn’t connect" message={errorText(connect.error)} /> : null}
          <Button
            label="Connect Health Connect"
            icon="heart-pulse"
            onPress={() => connect.mutate()}
            loading={connect.isPending}
            fullWidth
          />
        </Surface>
      ) : elsewhere ? (
        <Surface style={styles.card}>
          <AppText variant="h3">Importing into {elsewhere.name}</AppText>
          <AppText variant="bodySecondary">
            Health Connect holds one set of data for the whole phone, so only one account imports it at a time — otherwise both
            accounts would get the same steps and workouts. This account keeps what it already imported.
          </AppText>
          {connect.isError ? <ErrorState title="Couldn’t connect" message={errorText(connect.error)} /> : null}
          <Button
            label="Import into this account instead"
            icon="swap-horizontal"
            onPress={() => setConfirmMove(true)}
            loading={connect.isPending}
            fullWidth
          />
          <Button label="Turn off for this account" variant="secondary" onPress={() => disconnect.mutate()} fullWidth />
        </Surface>
      ) : (
        <>
          <Surface style={styles.card}>
            <View style={styles.row}>
              <Icon name="check-circle" color="positive" />
              <AppText variant="bodyStrong" style={styles.flex}>
                Connected
              </AppText>
              <AppText variant="caption">{syncedAgo(settings.data.healthLastSyncAt)}</AppText>
            </View>
            {lastResult ? <AppText variant="bodySecondary">{describe(lastResult)}</AppText> : null}
            {sync.isError ? <ErrorState title="Sync failed" message={errorText(sync.error)} /> : null}
            <Button label="Sync now" icon="sync" onPress={() => sync.mutate()} loading={sync.isPending} fullWidth />
            <AppText variant="caption">Thrumwell also syncs when you open it (at most every 15 minutes).</AppText>
          </Surface>

          <Surface style={styles.card}>
            <AppText variant="h3">Allowed data</AppText>
            {HEALTH_RECORD_TYPES.map((t) => {
              const on = status.data!.granted.has(t);
              return (
                <View
                  key={t}
                  style={styles.row}
                  accessible
                  accessibilityLabel={`${HEALTH_RECORD_LABELS[t]}: ${on ? 'allowed' : 'not allowed'}`}>
                  <Icon name={on ? 'check' : 'close'} size={18} color={on ? 'accent' : 'textTertiary'} />
                  <AppText variant="body" color={on ? 'text' : 'textTertiary'}>
                    {HEALTH_RECORD_LABELS[t]}
                  </AppText>
                </View>
              );
            })}
            <Button label="Manage in Health Connect" variant="secondary" onPress={openHealthConnect} fullWidth />
          </Surface>

          <Surface style={styles.card}>
            <AppText variant="h3">Imported data</AppText>
            <AppText variant="bodySecondary">
              {summary.data
                ? `${summary.data.workouts} workout${summary.data.workouts === 1 ? '' : 's'} and ${summary.data.days} day${summary.data.days === 1 ? '' : 's'} of activity are stored on this phone.`
                : ' '}
            </AppText>
            <Button label="Stop syncing" variant="secondary" onPress={() => disconnect.mutate()} fullWidth />
            <Button label="Remove imported data" variant="danger" onPress={() => setConfirmRemove(true)} fullWidth />
            <AppText variant="caption">
              Stopping keeps what was imported. To revoke access entirely, use Manage in Health Connect.
            </AppText>
          </Surface>
        </>
      )}
      <ConfirmationDialog
        visible={confirmMove}
        title="Move Health Connect here?"
        message={`${elsewhere?.name ?? 'The other account'} stops importing from Health Connect and this account starts. Data already imported stays where it is.`}
        confirmLabel="Move"
        onCancel={() => setConfirmMove(false)}
        onConfirm={() => {
          setConfirmMove(false);
          connect.mutate();
        }}
      />
      <ConfirmationDialog
        visible={confirmRemove}
        title="Remove imported data?"
        message="Workouts and daily activity imported from Health Connect are deleted from Thrumwell. Your own logs and Health Connect itself are not affected."
        confirmLabel="Remove"
        destructive
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          remove.mutate();
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
