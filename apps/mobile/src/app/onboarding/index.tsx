import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AuthShell, useCompactHeight } from '@/components/layout/auth-shell';
import { AppText, BRAND_MARK_RATIO, BrandMark, Button, Reveal } from '@/components/ui';
import { useOptionalProfiles } from '@/database/profiles-context';
import { Space } from '@/theme/tokens';

export default function WelcomeScreen() {
  const { width, height } = useWindowDimensions();
  const compact = useCompactHeight();
  const profilesCtx = useOptionalProfiles();
  const hasOtherProfiles = (profilesCtx?.profiles.length ?? 0) > 1;
  // As large as fits above the text; it runs off the right edge on purpose.
  const mark = Math.min(width * 1.05, (height * (compact ? 0.28 : 0.42)) / BRAND_MARK_RATIO, 520);

  return (
    <AuthShell>
      <View style={[styles.art, { height: mark * BRAND_MARK_RATIO }]}>
        <View style={{ position: 'absolute', right: -mark * 0.16 }}>
          <Reveal>
            <BrandMark width={mark} />
          </Reveal>
        </View>
      </View>

      <View style={styles.bottom}>
        <Reveal index={1}>
          <View style={styles.text}>
            <AppText variant="display" accessibilityRole="header">
              Thrumwell
            </AppText>
            <AppText variant="h2">Your health, in rhythm.</AppText>
            <AppText variant="body" color="textSecondary">
              Food, workouts and weight in one daily view. There’s no sign-up, and your diary stays on this phone. Only AI
              photo analysis needs the internet.
            </AppText>
          </View>
        </Reveal>
        <View style={styles.actions}>
          <Button label="Get started" onPress={() => router.push('/onboarding/body')} fullWidth />
          <Button label="Restore from a backup" variant="ghost" onPress={() => router.push('/restore')} fullWidth />
          {hasOtherProfiles ? (
            <Button label="Switch account" variant="ghost" onPress={() => router.push('/settings/profiles')} fullWidth />
          ) : null}
        </View>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  art: { marginTop: Space.sm },
  bottom: { flexGrow: 1, justifyContent: 'flex-end', gap: Space.xxxl },
  text: { gap: Space.md },
  actions: { gap: Space.xs },
});
