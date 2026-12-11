import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ConfirmationDialog, ErrorState, InputField, ListRow, LoadingState, Surface } from '@/components/ui';
import { useCleanUpPhotos, useClearAllData, useCreateBackup, useExportCsv, useStorageUsage } from '@/features/backup/queries';
import { formatBytes, PickerCancelled } from '@/services/backup/backup-service';
import { MIN_PASSPHRASE } from '@/services/backup/envelope';
import { useTheme } from '@/theme/theme-provider';
import { useOptionalProfiles } from '@/database/profiles-context';
import { Space } from '@/theme/tokens';

const realError = (e: unknown) => (e && !(e instanceof PickerCancelled) ? e : null);

export default function DataSettingsScreen() {
  return (
    <ScreenContainer>
      <StackHeader title="Data & storage" />
      <AppText variant="bodySecondary">
        Everything you log is stored only on this phone. Back it up regularly — if the phone is lost or the app is uninstalled, a
        backup file is the only way to get it back.
      </AppText>
      <BackupCard />
      <Surface padded={false}>
        <ListRow
          icon="backup-restore"
          title="Restore from a backup"
          subtitle="Preview first; nothing is overwritten without asking"
          onPress={() => router.push('/restore')}
          last
        />
      </Surface>
      <ExportCard />
      <StorageCard />
      <EraseCard />
    </ScreenContainer>
  );
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{label}</AppText>
        {hint ? <AppText variant="caption">{hint}</AppText> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent, false: colors.border }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

function BackupCard() {
  const usage = useStorageUsage();
  const backup = useCreateBackup();
  const [photos, setPhotos] = useState(false);
  const [encrypt, setEncrypt] = useState(false);
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');

  const passError =
    encrypt && pass.length > 0 && pass.length < MIN_PASSPHRASE ? `At least ${MIN_PASSPHRASE} characters.` : undefined;
  const confirmError = encrypt && confirm.length > 0 && confirm !== pass ? 'Passphrases don’t match.' : undefined;
  const ready = !encrypt || (pass.length >= MIN_PASSPHRASE && confirm === pass);
  const error = realError(backup.error);

  return (
    <Surface style={styles.card}>
      <AppText variant="h3">Back up</AppText>
      <AppText variant="bodySecondary">
        Profile, goals, food diary, foods you created, workouts, weight, measurements, reminders and preferences — saved as one
        file in a folder you choose (Downloads, Google Drive…).
      </AppText>
      <Toggle
        label="Include meal photos"
        hint={usage.data ? `${usage.data.photoCount} photos · ${formatBytes(usage.data.photoBytes)}` : undefined}
        value={photos}
        onChange={setPhotos}
      />
      <Toggle
        label="Encrypt with a passphrase"
        hint="Recommended if you keep the file in the cloud."
        value={encrypt}
        onChange={setEncrypt}
      />
      {encrypt ? (
        <>
          <InputField
            label="Passphrase"
            value={pass}
            onChangeText={setPass}
            secureTextEntry
            autoCapitalize="none"
            error={passError}
          />
          <InputField
            label="Repeat passphrase"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            error={confirmError}
          />
          <AppText variant="caption">
            There’s no way to recover a forgotten passphrase — without it the backup can’t be opened.
          </AppText>
        </>
      ) : null}
      {backup.isSuccess && backup.data ? (
        <AppText variant="bodySecondary" color="positive">
          Saved {backup.data}
        </AppText>
      ) : null}
      {error ? <ErrorState title="Couldn’t save the backup" message="Try another folder, or try again." /> : null}
      <Button
        label={backup.isPending ? 'Saving…' : 'Save backup'}
        icon="content-save-outline"
        loading={backup.isPending}
        disabled={!ready || backup.isPending}
        onPress={() => backup.mutate({ includePhotos: photos, ...(encrypt ? { passphrase: pass } : {}) })}
        fullWidth
      />
    </Surface>
  );
}

function ExportCard() {
  const csv = useExportCsv();
  const error = realError(csv.error);
  return (
    <Surface style={styles.card}>
      <AppText variant="h3">Export for spreadsheets</AppText>
      <AppText variant="bodySecondary">
        CSV files of your food diary, workouts and weight, for Excel or Google Sheets. Not for restoring.
      </AppText>
      {csv.isSuccess ? (
        <AppText variant="bodySecondary" color="positive">
          Saved {csv.data.map((f) => `${f.name} (${f.rows} rows)`).join(', ')}
        </AppText>
      ) : null}
      {error ? <ErrorState title="Couldn’t export" message="Try another folder, or try again." /> : null}
      <Button
        label="Export CSV"
        icon="file-delimited-outline"
        variant="secondary"
        loading={csv.isPending}
        onPress={() => csv.mutate()}
        fullWidth
      />
    </Surface>
  );
}

function StorageCard() {
  const usage = useStorageUsage();
  const clean = useCleanUpPhotos();
  const u = usage.data;
  return (
    <Surface style={styles.card}>
      <AppText variant="h3">Storage</AppText>
      {usage.isError ? (
        <ErrorState title="Couldn’t measure storage" onRetry={() => void usage.refetch()} />
      ) : !u ? (
        <LoadingState />
      ) : (
        <>
          <Row label="Database" value={formatBytes(u.databaseBytes)} />
          <Row label="Meal photos" value={`${u.photoCount} · ${formatBytes(u.photoBytes)}`} />
          {u.orphanCount > 0 || u.missingCount > 0 ? (
            <>
              <AppText variant="bodySecondary">
                {[
                  u.orphanCount > 0
                    ? `${u.orphanCount} unused photo${u.orphanCount === 1 ? '' : 's'} (${formatBytes(u.orphanBytes)})`
                    : null,
                  u.missingCount > 0
                    ? `${u.missingCount} meal${u.missingCount === 1 ? '' : 's'} pointing to a missing photo`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' and ')}
                .
              </AppText>
              <Button
                label="Clean up"
                icon="broom"
                variant="secondary"
                loading={clean.isPending}
                onPress={() => clean.mutate()}
                fullWidth
              />
            </>
          ) : (
            <AppText variant="caption">Nothing to clean up.</AppText>
          )}
          {clean.isSuccess ? (
            <AppText variant="bodySecondary" color="positive">
              Removed {clean.data.deleted} file{clean.data.deleted === 1 ? '' : 's'} ({formatBytes(clean.data.freedBytes)}), fixed{' '}
              {clean.data.fixedLinks} link{clean.data.fixedLinks === 1 ? '' : 's'}.
            </AppText>
          ) : null}
        </>
      )}
    </Surface>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText variant="body" style={styles.flex}>
        {label}
      </AppText>
      <AppText variant="bodySecondary" numeric>
        {value}
      </AppText>
    </View>
  );
}

function EraseCard() {
  const clear = useClearAllData();
  const [confirming, setConfirming] = useState(false);
  const accounts = useOptionalProfiles();
  const shared = (accounts?.profiles.length ?? 1) > 1;
  return (
    <Surface style={styles.card}>
      <AppText variant="h3">Erase all data</AppText>
      <AppText variant="bodySecondary">
        {shared
          ? `Deletes ${accounts!.activeProfile.name}’s profile, diary, workouts, weight, photos and reminders and starts this account over. Other accounts and the AI setup they share aren’t touched. The built-in food and exercise databases stay.`
          : 'Deletes your profile, diary, workouts, weight, photos, reminders and AI token from this phone and starts over. The built-in food and exercise databases stay.'}
      </AppText>
      {clear.isError ? <ErrorState title="Couldn’t erase everything" message="Try again." /> : null}
      <Button
        label="Erase all data"
        icon="delete-forever-outline"
        variant="danger"
        loading={clear.isPending}
        onPress={() => setConfirming(true)}
        fullWidth
      />
      <ConfirmationDialog
        visible={confirming}
        title="Erase all data?"
        message="This can’t be undone. Save a backup first if you might want this data again."
        confirmLabel="Erase everything"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          clear.mutate();
        }}
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
