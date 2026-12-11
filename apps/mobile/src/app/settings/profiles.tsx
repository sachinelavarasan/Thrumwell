import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ConfirmationDialog, Icon, IconButton, InputField, Surface } from '@/components/ui';
import { PIN_RE, type AppProfile } from '@/database/profiles';
import { useProfiles } from '@/database/profiles-context';
import { useOnboarded } from '@/features/profile/queries';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

export default function ProfilesSettingsScreen() {
  const { colors } = useTheme();
  const { profiles, activeProfile, switchProfile, addProfile, renameProfile, removeProfile } = useProfiles();
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AppProfile | null>(null);
  // Nothing to protect until the account is set up; a PIN set earlier can still be removed.
  const onboarded = useOnboarded().data === true;

  function handleAdd() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    addProfile(trimmed);
    setNewName('');
  }

  function handleSwitch(id: string) {
    if (id === activeProfile.id) return;
    switchProfile(id);
  }

  function startRename(p: AppProfile) {
    setRenamingId(p.id);
    setRenameValue(p.name);
  }

  function saveRename() {
    if (renamingId && renameValue.trim()) {
      renameProfile(renamingId, renameValue.trim());
    }
    setRenamingId(null);
    setRenameValue('');
  }

  return (
    <ScreenContainer>
      <StackHeader title="Accounts" />
      <AppText variant="bodySecondary">
        Each account is completely separate on this phone — with its own setup, diary, goals, weights, workouts, custom foods, settings and backups.
      </AppText>

      <View style={styles.list}>
        {profiles.map((p) => {
          const active = p.id === activeProfile.id;
          const initial = p.name.trim().charAt(0).toUpperCase() || 'P';
          const isRenaming = renamingId === p.id;

          return (
            <Surface key={p.id} style={[styles.card, active && { borderColor: colors.accent, borderWidth: 1.5 }]}>
              {isRenaming ? (
                <View style={styles.renameBox}>
                  <InputField
                    label="Account name"
                    value={renameValue}
                    onChangeText={setRenameValue}
                    autoFocus
                    returnKeyType="done"
                    onSubmitEditing={saveRename}
                  />
                  <View style={styles.renameActions}>
                    <View style={styles.flex}>
                      <Button label="Cancel" variant="secondary" onPress={() => setRenamingId(null)} fullWidth />
                    </View>
                    <View style={styles.flex}>
                      <Button label="Save" onPress={saveRename} disabled={!renameValue.trim()} fullWidth />
                    </View>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => handleSwitch(p.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={active ? `${p.name}, active account` : `Switch to ${p.name}`}
                  style={styles.row}
                >
                  <View style={[styles.avatar, { backgroundColor: active ? colors.accentMuted : colors.surfaceMuted }]}>
                    <AppText variant="h3" color={active ? 'accent' : 'text'}>
                      {initial}
                    </AppText>
                  </View>
                  <View style={styles.flex}>
                    <View style={styles.nameRow}>
                      <AppText variant="bodyStrong">{p.name}</AppText>
                      {p.pin ? <Icon name="lock-outline" size={14} color="textTertiary" /> : null}
                    </View>
                    <AppText variant="caption" color={active ? 'accent' : 'textSecondary'}>
                      {active ? 'Active account' : 'Tap to switch'}
                    </AppText>
                  </View>
                  <IconButton
                    icon="pencil-outline"
                    label={`Rename ${p.name}`}
                    onPress={() => startRename(p)}
                  />
                  {profiles.length > 1 ? (
                    <IconButton
                      icon="trash-can-outline"
                      label={`Delete ${p.name}`}
                      onPress={() => setDeleteTarget(p)}
                    />
                  ) : null}
                  {active ? <Icon name="check-circle" color="accent" size={22} /> : null}
                </Pressable>
              )}
            </Surface>
          );
        })}
      </View>

      {onboarded || activeProfile.pin ? <PinCard key={activeProfile.id} profile={activeProfile} /> : null}

      <Surface style={styles.addCard}>
        <AppText variant="h3">Add account</AppText>
        <AppText variant="bodySecondary">
          Starts a fresh account setup from the beginning (or lets you restore a backup). Great for a family member sharing this phone, or a separate cut or bulk track.
        </AppText>
        <InputField
          label="Account name"
          placeholder="e.g. Priya, Cut phase"
          value={newName}
          onChangeText={setNewName}
          returnKeyType="done"
          onSubmitEditing={handleAdd}
        />
        <Button
          label="Add account"
          icon="account-plus-outline"
          disabled={!newName.trim()}
          onPress={handleAdd}
          fullWidth
        />
      </Surface>

      <ConfirmationDialog
        visible={!!deleteTarget}
        title={`Delete ${deleteTarget?.name ?? 'account'}?`}
        message={`This permanently removes ${deleteTarget?.pin ? 'this PIN-locked' : 'this'} account's diary, goals, weights, workouts and custom foods from this phone.${deleteTarget?.pin && deleteTarget.id !== activeProfile.id ? ' It is deleted without being opened.' : ''}`}
        confirmLabel="Delete account"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) removeProfile(target.id);
        }}
      />
    </ScreenContainer>
  );
}

/** Set or remove the active account's PIN. */
function PinCard({ profile }: { profile: AppProfile }) {
  const { setPin, removePin } = useProfiles();
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const digits = (t: string) => t.replace(/\D/g, '').slice(0, 8);

  const save = async () => {
    setNotice(null);
    if (!PIN_RE.test(pin)) return setError('Use 4 to 8 digits.');
    if (pin !== confirm) return setError('The two PINs don’t match.');
    setBusy(true);
    await setPin(pin);
    setBusy(false);
    setPinValue('');
    setConfirm('');
    setError(null);
    setNotice('PIN set. This account now asks for it when opened.');
  };

  const remove = async () => {
    setNotice(null);
    setBusy(true);
    const ok = await removePin(pin);
    setBusy(false);
    setPinValue('');
    if (!ok) return setError('Wrong PIN.');
    setError(null);
    setNotice('PIN removed.');
  };

  return (
    <Surface style={styles.addCard}>
      <View style={styles.nameRow}>
        <Icon name={profile.pin ? 'lock-outline' : 'lock-open-outline'} size={18} color="textSecondary" />
        <AppText variant="h3">{profile.pin ? `${profile.name} is locked with a PIN` : `Lock ${profile.name} with a PIN`}</AppText>
      </View>
      <AppText variant="bodySecondary">
        {profile.pin
          ? 'The PIN is asked for when this account is opened, switched to, or after 5 minutes in the background.'
          : 'Keeps others who share this phone out of this account’s diary. It’s a privacy lock: a forgotten PIN can’t be recovered.'}
      </AppText>
      {profile.pin ? (
        <>
          <InputField
            label="Current PIN"
            value={pin}
            onChangeText={(t) => {
              setPinValue(digits(t));
              setError(null);
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={8}
            error={error ?? undefined}
          />
          <Button
            label="Remove PIN"
            variant="secondary"
            icon="lock-open-variant-outline"
            loading={busy}
            disabled={pin.length < 4}
            onPress={() => void remove()}
            fullWidth
          />
        </>
      ) : (
        <>
          <InputField
            label="New PIN (4–8 digits)"
            value={pin}
            onChangeText={(t) => {
              setPinValue(digits(t));
              setError(null);
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={8}
          />
          <InputField
            label="Repeat PIN"
            value={confirm}
            onChangeText={(t) => {
              setConfirm(digits(t));
              setError(null);
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={8}
            error={error ?? undefined}
          />
          <Button
            label="Set PIN"
            icon="lock-outline"
            loading={busy}
            disabled={pin.length < 4 || confirm.length < 4}
            onPress={() => void save()}
            fullWidth
          />
        </>
      )}
      {notice ? (
        <AppText variant="bodySecondary" color="positive" accessibilityLiveRegion="polite">
          {notice}
        </AppText>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  list: { gap: Space.md },
  card: { padding: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  avatar: { width: 44, height: 44, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  renameBox: { gap: Space.md },
  renameActions: { flexDirection: 'row', gap: Space.sm },
  addCard: { gap: Space.md },
});
