import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Icon, InputField } from '@/components/ui';
import { useProfiles } from '@/database/profiles-context';
import { useTheme } from '@/theme/theme-provider';
import { MaxContentWidth, Radius, Space, TouchTarget } from '@/theme/tokens';

/**
 * Shown when the app starts and there's an account to choose: pick who's
 * using Thrumwell, or create a new account (which goes to its setup).
 * Rendered outside any account's database, like the lock screen.
 */
export function AccountPicker() {
  const { colors } = useTheme();
  const { profiles, activeProfile, chooseAccount, createAccount } = useProfiles();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  const create = () => {
    const trimmed = name.trim();
    if (trimmed) createAccount(trimmed);
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <AppText variant="h1" align="center" accessibilityRole="header">
            Who’s using Thrumwell?
          </AppText>
          <AppText variant="bodySecondary" align="center">
            Each account keeps its own diary, goals and progress.
          </AppText>
        </View>

        <View style={styles.list}>
          {profiles.map((p) => {
            const initial = p.name.trim().charAt(0).toUpperCase() || 'P';
            const last = p.id === activeProfile.id;
            const status = [p.setUp ? null : 'Not set up yet', last ? 'Last used' : null].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${p.name}${p.pin ? ', locked' : ''}${status ? `, ${status}` : ''}`}
                onPress={() => chooseAccount(p.id)}
                style={({ pressed }) => [styles.row, { backgroundColor: colors.surface, opacity: pressed ? 0.7 : 1 }]}>
                <View style={[styles.avatar, { backgroundColor: colors.accentMuted }]}>
                  <AppText variant="bodyStrong" color="accent">
                    {initial}
                  </AppText>
                </View>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {p.name}
                  </AppText>
                  {status ? (
                    <AppText variant="caption" color="textSecondary">
                      {status}
                    </AppText>
                  ) : null}
                </View>
                {p.pin ? <Icon name="lock-outline" size={18} color="textTertiary" /> : null}
                <Icon name="chevron-right" size={20} color="textTertiary" />
              </Pressable>
            );
          })}
        </View>

        {creating ? (
          <View style={styles.create}>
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
            <Button label="Create account" icon="account-plus-outline" onPress={create} disabled={!name.trim()} fullWidth />
            <Button
              label="Cancel"
              variant="ghost"
              onPress={() => {
                setCreating(false);
                setName('');
              }}
              fullWidth
            />
          </View>
        ) : (
          <Button
            label="Create new account"
            icon="account-plus-outline"
            variant="secondary"
            onPress={() => setCreating(true)}
            fullWidth
          />
        )}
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
  head: { gap: Space.sm },
  list: { gap: Space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    minHeight: TouchTarget + Space.md,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.sm,
    borderRadius: Radius.md,
  },
  avatar: { width: 40, height: 40, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  create: { gap: Space.md },
});
