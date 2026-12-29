import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AccountLeaf, AuthShell, useCompactHeight } from '@/components/layout/auth-shell';
import { AppText, Button, Collapse, Icon, Leaf, leafCorners, PressableScale } from '@/components/ui';
import { useProfiles } from '@/database/profiles-context';
import { useTheme } from '@/theme/theme-provider';
import { Space, TouchTarget } from '@/theme/tokens';

/** Wrong guesses allowed before a pause. */
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 30_000;

const MIN_PIN = 4;
const MAX_PIN = 8;
const KEY_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

/**
 * Shown instead of the app while the active account is PIN-locked. Rendered
 * outside the account's database, so nothing of the account is read until it
 * is unlocked. Other accounts can be opened from here.
 */
export function LockScreen() {
  const { activeProfile, profiles, unlock, switchProfile } = useProfiles();
  const compact = useCompactHeight();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [showForgot, setShowForgot] = useState(false);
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
    setShowForgot(false);
  }

  const blocked = blockedUntil > now;
  useEffect(() => {
    if (!blocked) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [blocked]);

  const submit = async () => {
    if (busy || blocked || pin.length < MIN_PIN) return;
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
  const wait = Math.max(0, Math.ceil((blockedUntil - now) / 1000));
  const idle = !busy && !blocked;

  const press = (digit: string) => {
    setPin((p) => (p.length < MAX_PIN ? p + digit : p));
    setError(null);
  };

  return (
    <AuthShell>
      {others.length > 0 ? (
        <View style={styles.others}>
          {others.map((p) => (
            <PressableScale
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${p.name}${p.pin ? ', locked' : ''}`}
              onPress={() => switchProfile(p.id)}
              style={styles.other}>
              <AccountLeaf name={p.name} size={32} />
              <AppText variant="bodySecondary" numberOfLines={1} style={styles.otherName}>
                {p.name}
              </AppText>
            </PressableScale>
          ))}
        </View>
      ) : null}

      <View style={styles.head}>
        {compact ? null : <AccountLeaf name={activeProfile.name} size={72} />}
        <AppText variant="title" align="center" numberOfLines={2} accessibilityRole="header">
          {activeProfile.name}
        </AppText>
        <View
          accessible
          accessibilityLabel="PIN"
          accessibilityValue={{ text: `${pin.length} ${pin.length === 1 ? 'digit' : 'digits'} entered` }}
          style={styles.pin}>
          {Array.from({ length: Math.max(MIN_PIN, pin.length) }, (_, i) => (
            <Leaf key={i} size={20} color={i < pin.length ? 'accent' : 'surfaceMuted'} />
          ))}
        </View>
        <AppText
          variant="bodySecondary"
          align="center"
          color={blocked ? 'warning' : error ? 'negative' : 'textSecondary'}
          // The countdown changes every second; only announce it once, when it starts.
          accessibilityLabel={blocked ? 'Too many wrong tries. Try again in 30 seconds.' : undefined}
          accessibilityLiveRegion="polite"
          style={styles.status}>
          {blocked ? `Too many wrong tries. Try again in ${wait} s.` : (error ?? 'This account is locked')}
        </AppText>
      </View>

      <View style={styles.pad}>
        {KEY_ROWS.map((row) => (
          <View key={row[0]} style={styles.keyRow}>
            {row.map((d) => (
              <Key key={d} label={d} onPress={() => press(d)} disabled={!idle} />
            ))}
          </View>
        ))}
        <View style={styles.keyRow}>
          <Key label="Delete last digit" onPress={() => setPin((p) => p.slice(0, -1))} disabled={!idle || !pin} plain>
            <Icon name="backspace-outline" size={24} />
          </Key>
          <Key label="0" onPress={() => press('0')} disabled={!idle} />
          <Key label="Unlock" onPress={() => void submit()} disabled={!idle || pin.length < MIN_PIN} busy={busy} primary>
            <Icon name="arrow-right" size={26} color="onAccent" />
          </Key>
        </View>
      </View>

      <View>
        <Button label="Forgot PIN?" variant="ghost" onPress={() => setShowForgot((v) => !v)} fullWidth />
        <Collapse open={showForgot}>
          <AppText variant="bodySecondary" align="center" accessibilityLiveRegion="polite">
            A PIN can’t be recovered. Another account on this phone can delete this account (and its data) from Accounts.
          </AppText>
        </Collapse>
      </View>
    </AuthShell>
  );
}

/** One key of the PIN pad. Shows its label unless given an icon. */
function Key({
  label,
  onPress,
  disabled,
  busy,
  plain,
  primary,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  busy?: boolean;
  plain?: boolean;
  primary?: boolean;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const backgroundColor = primary ? colors.accent : plain ? 'transparent' : colors.surface;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, busy: !!busy }}
      disabled={disabled}
      onPress={onPress}
      outerStyle={styles.flex}
      style={[styles.key, primary ? styles.keyLeaf : styles.keyRound, { backgroundColor, opacity: disabled ? 0.35 : 1 }]}>
      {children ?? (
        <AppText variant="metric" numeric maxFontSizeMultiplier={1.3}>
          {label}
        </AppText>
      )}
    </PressableScale>
  );
}

const KEY_HEIGHT = 64;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  others: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: Space.xl, rowGap: Space.xs },
  other: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, minHeight: TouchTarget },
  otherName: { maxWidth: 120 },
  head: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: Space.lg },
  pin: { flexDirection: 'row', gap: Space.md, paddingTop: Space.sm },
  // Room for two lines, so the pad doesn't move when a message wraps.
  status: { minHeight: 40 },
  pad: { gap: Space.sm },
  keyRow: { flexDirection: 'row', gap: Space.sm },
  key: { height: KEY_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  keyRound: { borderRadius: KEY_HEIGHT / 2 },
  keyLeaf: leafCorners(KEY_HEIGHT / 2, Space.sm),
});
