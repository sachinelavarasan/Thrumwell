import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/layout/screen';
import { AppText, Button, Icon, Surface } from '@/components/ui';
import { useOptionalProfiles } from '@/database/profiles-context';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

const POINTS = [
  { icon: 'cellphone-lock', text: 'No account. Your data stays on this phone.' },
  { icon: 'wifi-off', text: 'Works offline — internet only for AI photo analysis.' },
  { icon: 'calculator-variant-outline', text: 'Targets from your body and goal, editable any time.' },
] as const;

export default function WelcomeScreen() {
  const { colors } = useTheme();
  const profilesCtx = useOptionalProfiles();
  const hasOtherProfiles = (profilesCtx?.profiles.length ?? 0) > 1;
  return (
    <ScreenContainer>
      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: colors.accentMuted }]}>
          <Icon name="leaf" size={32} color="accent" />
        </View>
        <AppText variant="display">Thrumwell</AppText>
        <AppText variant="bodySecondary">
          Track food, workouts and weight in one calm daily view. Setup takes about a minute.
        </AppText>
      </View>
      <Surface style={styles.points}>
        {POINTS.map((p) => (
          <View key={p.icon} style={styles.point}>
            <Icon name={p.icon} color="accent" />
            <AppText variant="body" style={styles.pointText}>
              {p.text}
            </AppText>
          </View>
        ))}
      </Surface>
      <Button label="Get started" onPress={() => router.push('/onboarding/body')} fullWidth />
      <Button label="Restore from a backup" variant="ghost" onPress={() => router.push('/restore')} fullWidth />
      {hasOtherProfiles ? (
        <Button label="Switch account" variant="ghost" onPress={() => router.push('/settings/profiles')} fullWidth />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Space.md, paddingTop: Space.huge },
  logo: { width: 64, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  points: { gap: Space.lg },
  point: { flexDirection: 'row', gap: Space.md, alignItems: 'flex-start' },
  pointText: { flex: 1 },
});
