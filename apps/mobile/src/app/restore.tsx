import { previewRestore, type Backup, type BackupTable, type RestoreMode, type RestoreResult } from '@thrumwell/db';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ConfirmationDialog, ErrorState, InputField, Surface } from '@/components/ui';
import { useDatabase } from '@/database/context';
import { useOptionalProfiles } from '@/database/profiles-context';
import { useRestore } from '@/features/backup/queries';
import { useProfile } from '@/features/profile/queries';
import { openBackupText, pickBackupText, PickerCancelled, unlockBackup } from '@/services/backup/backup-service';
import type { EncryptedBackup } from '@/services/backup/envelope';
import { Space } from '@/theme/tokens';

const LABELS: Partial<Record<BackupTable, string>> = {
  profiles: 'Profile',
  goals: 'Goal & targets',
  target_history: 'Target history',
  app_settings: 'Preferences',
  reminders: 'Reminders',
  food_items: 'Foods you created',
  food_products: 'Scanned products',
  ai_analysis_history: 'Photo analyses',
  food_logs: 'Meals logged',
  food_log_items: 'Diary items',
  food_favorites: 'Favourites',
  meal_templates: 'Saved meals',
  exercises: 'Exercises you created',
  workout_routines: 'Workout routines',
  workouts: 'Workouts',
  workout_sets: 'Sets',
  workout_routes: 'Walk & run routes',
  activity_logs: 'Daily activity',
  bodyweight_entries: 'Weigh-ins',
  body_measurements: 'Measurements',
  water_logs: 'Water',
};

type Step =
  | { kind: 'pick' }
  | { kind: 'locked'; envelope: EncryptedBackup }
  | { kind: 'preview'; backup: Backup }
  | { kind: 'done'; result: RestoreResult };

const yieldToUi = () => new Promise((r) => setTimeout(r, 30));

/**
 * Restore flow, reachable before onboarding too: pick a file → unlock if
 * encrypted → preview what it holds and what would be added → choose to add
 * to this phone (never overwrites) or replace everything (confirmed).
 */
export default function RestoreScreen() {
  const { db, schemaVersion } = useDatabase();
  const restore = useRestore();
  const [step, setStep] = useState<Step>({ kind: 'pick' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pass, setPass] = useState('');
  const [confirmReplace, setConfirmReplace] = useState(false);

  const choose = async () => {
    setError(null);
    setBusy(true);
    try {
      const opened = openBackupText(await pickBackupText(), schemaVersion);
      if (opened.kind === 'encrypted') setStep({ kind: 'locked', envelope: opened.envelope });
      else if (opened.result.ok) setStep({ kind: 'preview', backup: opened.result.backup });
      else setError(opened.result.message);
    } catch (e) {
      if (!(e instanceof PickerCancelled)) setError('Couldn’t read that file.');
    } finally {
      setBusy(false);
    }
  };

  const unlock = async (envelope: EncryptedBackup) => {
    setError(null);
    setBusy(true);
    await yieldToUi();
    try {
      const r = unlockBackup(envelope, pass, schemaVersion);
      if (r.ok) setStep({ kind: 'preview', backup: r.backup });
      else setError(r.message);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t open the backup.');
    } finally {
      setBusy(false);
    }
  };

  const apply = (backup: Backup, mode: RestoreMode) =>
    restore.mutate({ backup, mode }, { onSuccess: (result) => setStep({ kind: 'done', result }) });

  return (
    <ScreenContainer>
      <StackHeader title="Restore from a backup" />
      {error ? <ErrorState title="Can’t restore this file" message={error} /> : null}

      {step.kind === 'pick' ? (
        <Surface style={styles.card}>
          <AppText variant="bodySecondary">
            Choose a Thrumwell backup file. You’ll see what’s inside before anything changes on this phone.
          </AppText>
          <Button label="Choose backup file" icon="file-search-outline" loading={busy} onPress={() => void choose()} fullWidth />
        </Surface>
      ) : null}

      {step.kind === 'locked' ? (
        <Surface style={styles.card}>
          <AppText variant="h3">This backup is encrypted</AppText>
          <InputField label="Passphrase" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" autoFocus />
          <Button
            label={busy ? 'Unlocking…' : 'Unlock'}
            icon="lock-open-outline"
            loading={busy}
            disabled={!pass}
            onPress={() => void unlock(step.envelope)}
            fullWidth
          />
          <Button label="Choose another file" variant="ghost" onPress={() => setStep({ kind: 'pick' })} fullWidth />
        </Surface>
      ) : null}

      {step.kind === 'preview' ? (
        <Preview
          backup={step.backup}
          db={db}
          pending={restore.isPending}
          failed={restore.isError}
          onMerge={() => apply(step.backup, 'merge')}
          onReplace={() => setConfirmReplace(true)}
          onCancel={() => setStep({ kind: 'pick' })}
        />
      ) : null}

      {step.kind === 'done' ? (
        <Surface style={styles.card}>
          <AppText variant="h3">Restore complete</AppText>
          <AppText variant="body">
            {step.result.added.toLocaleString('en-US')} records added
            {step.result.kept ? `, ${step.result.kept.toLocaleString('en-US')} already on this phone and kept` : ''}
            {step.result.failed ? `, ${step.result.failed} couldn’t be restored` : ''}.
          </AppText>
          <Button label="Done" onPress={() => router.replace('/')} fullWidth />
        </Surface>
      ) : null}

      <ConfirmationDialog
        visible={confirmReplace}
        title="Replace all data on this phone?"
        message="Everything you’ve logged on this phone is deleted and replaced by the backup. This can’t be undone."
        confirmLabel="Replace"
        destructive
        onCancel={() => setConfirmReplace(false)}
        onConfirm={() => {
          setConfirmReplace(false);
          if (step.kind === 'preview') apply(step.backup, 'replace');
        }}
      />
    </ScreenContainer>
  );
}

function Preview({
  backup,
  db,
  pending,
  failed,
  onMerge,
  onReplace,
  onCancel,
}: {
  backup: Backup;
  db: ReturnType<typeof useDatabase>['db'];
  pending: boolean;
  failed: boolean;
  onMerge: () => void;
  onReplace: () => void;
  onCancel: () => void;
}) {
  const p = useMemo(() => previewRestore(db, backup), [db, backup]);
  const incoming = p.tables.reduce((a, t) => a + t.incoming, 0);
  const exported = new Date(p.exportedAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const visible = p.tables.filter((t) => LABELS[t.table]);
  const accounts = useOptionalProfiles();
  const here = useProfile().data?.name?.trim() || null;
  const theirs = p.profileName?.trim() || null;
  // Restoring someone else's backup would mix two people's data in one account.
  const mismatch = here && theirs && here.toLowerCase() !== theirs.toLowerCase() ? { here, theirs } : null;

  return (
    <>
      <Surface style={styles.card}>
        <AppText variant="h3">{p.profileName ? `${p.profileName}’s backup` : 'Backup'}</AppText>
        <AppText variant="bodySecondary">
          Made {exported}
          {p.appVersion ? ` · Thrumwell ${p.appVersion}` : ''}
          {p.firstDate && p.lastDate ? ` · ${p.firstDate} to ${p.lastDate}` : ''}
        </AppText>
        {visible.map((t) => (
          <View
            key={t.table}
            style={styles.row}
            accessible
            accessibilityLabel={`${LABELS[t.table]}: ${t.total}, ${t.incoming} new`}>
            <AppText variant="body" style={styles.flex}>
              {LABELS[t.table]}
            </AppText>
            <AppText variant="bodySecondary" numeric>
              {t.total}
              {t.incoming !== t.total ? ` (${t.incoming} new)` : ''}
            </AppText>
          </View>
        ))}
        {p.photos ? <AppText variant="caption">Includes {p.photos} meal photos.</AppText> : null}
      </Surface>

      {mismatch ? (
        <Surface muted style={styles.card} accessibilityRole="alert">
          <AppText variant="bodyStrong" color="warning">
            This backup is {mismatch.theirs}’s, but you’re in {mismatch.here}’s profile
          </AppText>
          <AppText variant="bodySecondary">
            Restoring here adds {mismatch.theirs}’s diary, weights and workouts to {mismatch.here}’s. To keep them apart,
            switch to (or add) {mismatch.theirs}’s profile first and restore there.
          </AppText>
          {accounts ? (
            <Button
              label="Switch profile"
              icon="account-switch-outline"
              variant="secondary"
              disabled={pending}
              onPress={() => router.push('/settings/profiles')}
              fullWidth
            />
          ) : null}
        </Surface>
      ) : null}

      <Surface style={styles.card}>
        <AppText variant="h3">{mismatch ? `Add to ${mismatch.here}’s profile anyway` : 'Add to this phone'}</AppText>
        <AppText variant="bodySecondary">
          Adds {incoming.toLocaleString('en-US')} new records. Anything already on this phone is kept as it is
          {p.keepsDeviceProfile ? ', including your current profile, goal and preferences' : ''}.
        </AppText>
        {failed ? <ErrorState title="Restore failed" message="Nothing was changed. Try again." /> : null}
        <Button
          label="Add to this phone"
          icon="database-import-outline"
          loading={pending}
          disabled={pending}
          onPress={onMerge}
          fullWidth
        />
        {p.keepsDeviceProfile ? (
          <Button label="Replace all data instead" variant="danger" disabled={pending} onPress={onReplace} fullWidth />
        ) : null}
        <Button label="Cancel" variant="ghost" disabled={pending} onPress={onCancel} fullWidth />
      </Surface>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
