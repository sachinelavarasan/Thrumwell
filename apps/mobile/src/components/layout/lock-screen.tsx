import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Icon, InputField } from '@/components/ui';
import { useProfiles } from '@/database/profiles-context';
import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Radius, Space, TouchTarget } from '@/theme/tokens';

/** Wrong guesses allowed before a pause. */
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 30_000;

/**
 * Shown instead of the app while the active account is PIN-locked. Rendered
 * outside the account's database, so nothing of the account is read until it
 * is unlocked. Other accounts can be opened from here.
 */
export function LockScreen() {
  const { colors } = useTheme();
  const { activeProfile, profiles, unlock, switchProfile } = useProfiles();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  // Reset when the account being unlocked changes.
  const [forId, setForId] = useState(activeProfile.id);
  if (forId !== activeProfile.id) {
    setForId(activeProfile.id);
    setPin('');
    setError(null);
    setAttempts(0);
    setBlockedUntil(0);
  }

  const blocked = blockedUntil > now;
  useEffect(() => {
    if (!blocked) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [blocked]);

  const submit = async () => {
    if (busy || blocked || pin.length < 4) return;
    setBusy(true);
    const ok = await unlock(pin);
    setBusy(false);
    if (ok) return;
    const n = attempts + 1;
    setPin('');
    if (n >= MAX_ATTEMPTS) {
      setAttempts(0);
      setBlockedUntil(Date.now() + LOCKOUT_MS);
      setNow(Date.now());
      setError(null);
    } else {
      setAttempts(n);
      setError(`Wrong PIN. ${MAX_ATTEMPTS - n} ${MAX_ATTEMPTS - n === 1 ? 'try' : 'tries'} left before a short pause.`);
    }
  };

  const others = profiles.filter((p) => p.id !== activeProfile.id);
  const initial = activeProfile.name.trim().charAt(0).toUpperCase() || 'P';
  const wait = Math.max(0, Math.ceil((blockedUntil - now) / 1000));

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <View style={[styles.avatar, { backgroundColor: colors.accentMuted }]}>
            <AppText variant="h1" color="accent">
              {initial}
            </AppText>
          </View>
          <AppText variant="h1" align="center" accessibilityRole="header">
            {activeProfile.name}
          </AppText>
          <View style={styles.lockRow}>
            <Icon name="lock-outline" size={16} color="textSecondary" />
            <AppText variant="bodySecondary">This account is locked</AppText>
          </View>
        </View>

        <InputField
          label="PIN"
          value={pin}
          onChangeText={(t) => {
            setPin(t.replace(/\D/g, '').slice(0, 8));
            setError(null);
          }}
          keyboardType="number-pad"
          secureTextEntry
          autoFocus
          maxLength={8}
          editable={!blocked}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          error={error ?? undefined}
        />
        {blocked ? (
          <AppText variant="bodySecondary" color="warning" accessibilityLiveRegion="polite">
            Too many wrong tries. Try again in {wait} s.
          </AppText>
        ) : null}
        <Button
          label="Unlock"
          icon="lock-open-outline"
          onPress={() => void submit()}
          loading={busy}
          disabled={blocked || pin.length < 4}
          fullWidth
        />

        {others.length > 0 ? (
          <View style={styles.others}>
            <AppText variant="label">Other accounts</AppText>
            {others.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${p.name}${p.pin ? ', locked' : ''}`}
                onPress={() => switchProfile(p.id)}
                style={({ pressed }) => [styles.other, { backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }]}>
                <AppText variant="bodyStrong" style={styles.flex}>
                  {p.name}
                </AppText>
                {p.pin ? <Icon name="lock-outline" size={18} color="textTertiary" /> : null}
                <Icon name="chevron-right" size={20} color="textTertiary" />
              </Pressable>
            ))}
          </View>
        ) : null}

        <AppText variant="caption" color="textTertiary" align="center">
          Forgot the PIN? It can’t be recovered. Another account on this phone can delete this account (and its data) from
          Accounts.
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: Space.xl,
    padding: Space.xxl,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  head: { alignItems: 'center', gap: Space.sm },
  avatar: { width: 72, height: 72, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  others: { gap: Space.sm },
  other: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    minHeight: TouchTarget,
    paddingHorizontal: Space.lg,
    borderRadius: Radius.md,
  },
});
