import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { AccountLeaf, AuthShell } from '@/components/layout/auth-shell';
import { AppText, BrandMark, Button, Icon, InputField, leafCorners, PressableScale, Reveal } from '@/components/ui';
import type { AppProfile } from '@/database/profiles';
import { useProfiles } from '@/database/profiles-context';
import { useTheme } from '@/theme/theme-provider';
import { Border, Space } from '@/theme/tokens';

/**
 * Shown when the app starts and there's an account to choose: pick who's
 * using Thrumwell, or create a new account (which goes to its setup).
 * Rendered outside any account's database, like the lock screen.
 */
export function AccountPicker() {
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  return (
    <AuthShell key={creating ? 'create' : 'pick'}>
      {creating ? <CreateAccount onCancel={() => setCreating(false)} /> : <PickAccount onCreate={() => setCreating(true)} />}
    </AuthShell>
  );
}

function PickAccount({ onCreate }: { onCreate: () => void }) {
  const { colors } = useTheme();
  const { profiles, activeProfile, chooseAccount } = useProfiles();
  const others = profiles.filter((p) => p.id !== activeProfile.id);

  return (
    <>
      <BrandMark width={44} />
      <AppText variant="display" accessibilityRole="header">
        Who’s using Thrumwell?
      </AppText>

      <View style={styles.accounts}>
        <Reveal>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={openLabel(activeProfile, true)}
            onPress={() => chooseAccount(activeProfile.id)}
            style={[styles.lastUsed, { backgroundColor: colors.accent }]}>
            <AppText variant="bodySecondary" color="onAccent">
              {statusOf(activeProfile, true)}
            </AppText>
            <View style={styles.lastUsedRow}>
              <AppText variant="title" color="onAccent" numberOfLines={2} style={styles.flex}>
                {activeProfile.name}
              </AppText>
              <Icon name={activeProfile.pin ? 'lock-outline' : 'arrow-right'} size={28} color="onAccent" />
            </View>
          </PressableScale>
        </Reveal>

        {others.map((p, i) => (
          <Reveal key={p.id} index={i + 1}>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={openLabel(p, false)}
              onPress={() => chooseAccount(p.id)}
              style={[styles.row, { borderBottomColor: colors.border }]}>
              <AccountLeaf name={p.name} />
              <View style={styles.flex}>
                <AppText variant="h2" numberOfLines={1}>
                  {p.name}
                </AppText>
                {p.setUp ? null : <AppText variant="bodySecondary">{statusOf(p, false)}</AppText>}
              </View>
              <Icon name={p.pin ? 'lock-outline' : 'arrow-right'} size={20} color="textSecondary" />
            </PressableScale>
          </Reveal>
        ))}
      </View>

      <View style={styles.bottom}>
        <Button label="Create new account" icon="plus" variant="secondary" onPress={onCreate} fullWidth />
      </View>
    </>
  );
}

function CreateAccount({ onCancel }: { onCancel: () => void }) {
  const { createAccount } = useProfiles();
  const [name, setName] = useState('');

  // The phone's back button returns to the list instead of leaving the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onCancel();
      return true;
    });
    return () => sub.remove();
  }, [onCancel]);

  const create = () => {
    const trimmed = name.trim();
    if (trimmed) createAccount(trimmed);
  };

  // Kept at the top of the page, clear of the keyboard.
  return (
    <>
      <View style={styles.head}>
        <AppText variant="display" accessibilityRole="header">
          Name the new account
        </AppText>
        <AppText variant="bodySecondary">It keeps its own diary, goals and progress on this phone.</AppText>
      </View>
      <InputField
        label="Account name"
        placeholder="e.g. Priya, Cut phase"
        value={name}
        onChangeText={setName}
        autoFocus
        maxLength={40}
        returnKeyType="done"
        onSubmitEditing={create}
      />
      <View style={styles.actions}>
        <Button label="Create account" onPress={create} disabled={!name.trim()} fullWidth />
        <Button label="Cancel" variant="ghost" onPress={onCancel} fullWidth />
      </View>
    </>
  );
}

function statusOf(p: AppProfile, last: boolean): string {
  return [p.setUp ? null : 'Not set up yet', last ? 'Last used' : null].filter(Boolean).join(' · ');
}

function openLabel(p: AppProfile, last: boolean): string {
  const status = statusOf(p, last);
  return `Open ${p.name}${p.pin ? ', locked' : ''}${status ? `, ${status}` : ''}`;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { gap: Space.md },
  accounts: { gap: Space.sm },
  lastUsed: {
    ...leafCorners(72, Space.md),
    minHeight: 176,
    paddingHorizontal: Space.xxxl,
    paddingVertical: Space.xxl,
    justifyContent: 'space-between',
    gap: Space.xxl,
  },
  lastUsedRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Space.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.lg,
    paddingVertical: Space.lg,
    borderBottomWidth: Border.width,
  },
  bottom: { flexGrow: 1, justifyContent: 'flex-end' },
  actions: { gap: Space.sm },
});
