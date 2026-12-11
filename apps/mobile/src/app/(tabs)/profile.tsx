import type { HeightUnit, WeightUnit } from '@thrumwell/db';
import { ageFromBirthYear, lengthFromCm, weightFromKg } from '@thrumwell/nutrition-core';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { AppText, ErrorState, Icon, ListRow, LoadingState, SegmentedControl, Surface } from '@/components/ui';
import { useDatabase } from '@/database/context';
import { useOptionalProfiles } from '@/database/profiles-context';
import { SourceBadge } from '@/features/goals/targets-editor';
import { ACTIVITY_LABEL, formatInt, GOAL_LABEL, SEX_LABEL } from '@/features/profile/labels';
import { useCurrentWeightKg, useGoal, useProfile } from '@/features/profile/queries';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const WEIGHT_OPTIONS = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
] as const satisfies readonly { value: WeightUnit; label: string }[];

const HEIGHT_OPTIONS = [
  { value: 'cm', label: 'cm' },
  { value: 'in', label: 'in' },
] as const satisfies readonly { value: HeightUnit; label: string }[];

const FOOD_UNIT_OPTIONS = [
  { value: 'g', label: 'grams' },
  { value: 'oz', label: 'ounces' },
] as const satisfies readonly { value: 'g' | 'oz'; label: string }[];

const WEEK_OPTIONS = [
  { value: 1, label: 'Monday' },
  { value: 0, label: 'Sunday' },
] as const satisfies readonly { value: 0 | 1; label: string }[];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="caption">{label}</AppText>
      {children}
    </View>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" accessibilityRole="header">
        {label}
      </AppText>
      {children}
    </View>
  );
}

function YouAndGoal() {
  const { colors } = useTheme();
  const profile = useProfile();
  const goal = useGoal();
  const weight = useCurrentWeightKg();
  const settings = useSettings();
  if (!profile.data || !goal.data || weight.data === undefined || !settings.data) return <LoadingState />;

  const p = profile.data;
  const g = goal.data;
  const { weightUnit: wu, heightUnit: hu } = settings.data;
  const facts = [
    SEX_LABEL[p.sex],
    `${ageFromBirthYear(p.birthYear)} years`,
    `${lengthFromCm(p.heightCm, hu)} ${hu}`,
    `${weightFromKg(weight.data, wu)} ${wu}`,
  ].join(' · ');
  const initial = p.name.trim().charAt(0).toUpperCase();

  return (
    <>
      <View style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: colors.accentMuted }]}>
          {initial ? (
            <AppText variant="h1" color="accent">
              {initial}
            </AppText>
          ) : (
            <Icon name="account" color="accent" size={28} />
          )}
        </View>
        <View style={styles.flex}>
          <AppText variant="h1">{p.name || 'You'}</AppText>
          <AppText variant="bodySecondary">{facts}</AppText>
        </View>
      </View>

      <Section label="Personal information">
        <Surface padded={false}>
          <ListRow
            icon="account-outline"
            title="Your details"
            subtitle="Name, sex, age, height"
            onPress={() => router.push('/settings/profile')}
          />
          <ListRow
            icon="walk"
            title={ACTIVITY_LABEL[p.activityLevel].label}
            subtitle={ACTIVITY_LABEL[p.activityLevel].description}
            onPress={() => router.push('/settings/profile')}
            last
          />
        </Surface>
      </Section>

      <Section label="Goal & nutrition targets">
        <Surface padded={false}>
          <ListRow
            icon="flag-outline"
            iconColor="gold"
            title={GOAL_LABEL[g.goalType].label}
            subtitle={g.targetWeightKg != null ? `Target ${weightFromKg(g.targetWeightKg, wu)} ${wu}` : undefined}
            onPress={() => router.push('/settings/goals')}
          />
          <ListRow
            icon="fire"
            iconColor="calories"
            title={`${formatInt(g.calorieTarget)} kcal a day`}
            subtitle={`Protein ${g.proteinTargetG} g · Carbs ${g.carbsTargetG} g · Fat ${g.fatTargetG} g · Fiber ${g.fiberTargetG} g`}
            trailing={<SourceBadge source={g.targetsSource} />}
            onPress={() => router.push('/settings/goals')}
            last
          />
        </Surface>
      </Section>
    </>
  );
}

export default function ProfileScreen() {
  const { schemaVersion } = useDatabase();
  const profilesCtx = useOptionalProfiles();
  const profiles = profilesCtx?.profiles ?? [];
  const activeProfileName = profilesCtx?.activeProfile.name ?? 'Default';
  const settings = useSettings();
  const update = useUpdateSetting();

  return (
    <ScreenContainer>
      <ScreenHeader title="Profile" />

      <YouAndGoal />

      <Section label="Accounts">
        <Surface padded={false}>
          <ListRow
            icon="account-switch-outline"
            title={activeProfileName}
            subtitle={
              profiles.length <= 1
                ? 'Add or switch accounts on this phone'
                : `${profiles.length} accounts on this phone · Tap to switch`
            }
            onPress={() => router.push('/settings/profiles')}
            last
          />
        </Surface>
      </Section>

      <Section label="Units & calendar">
        {settings.isPending ? (
          <LoadingState />
        ) : settings.isError ? (
          <ErrorState message="Couldn't read your preferences." onRetry={() => void settings.refetch()} />
        ) : (
          <Surface style={styles.group}>
            <Field label="Weight">
              <SegmentedControl
                accessibilityLabel="Weight unit"
                value={settings.data.weightUnit}
                options={WEIGHT_OPTIONS}
                onChange={(value) => update.mutate({ key: 'weightUnit', value })}
              />
            </Field>
            <Field label="Height & measurements">
              <SegmentedControl
                accessibilityLabel="Height unit"
                value={settings.data.heightUnit}
                options={HEIGHT_OPTIONS}
                onChange={(value) => update.mutate({ key: 'heightUnit', value })}
              />
            </Field>
            <Field label="Food amounts">
              <SegmentedControl
                accessibilityLabel="Food amount unit"
                value={settings.data.foodUnit}
                options={FOOD_UNIT_OPTIONS}
                onChange={(value) => update.mutate({ key: 'foodUnit', value })}
              />
            </Field>
            <Field label="Week starts on">
              <SegmentedControl
                accessibilityLabel="First day of the week"
                value={settings.data.weekStartsOn}
                options={WEEK_OPTIONS}
                onChange={(value) => update.mutate({ key: 'weekStartsOn', value })}
              />
            </Field>
          </Surface>
        )}
      </Section>

      <Section label="Health integrations">
        <Surface padded={false}>
          <ListRow
            icon="heart-pulse"
            iconColor={settings.data?.healthConnectEnabled ? 'coral' : 'textSecondary'}
            title="Health Connect"
            subtitle={settings.data?.healthConnectEnabled ? 'Connected' : 'Import steps and workouts'}
            value={settings.data?.healthConnectEnabled ? 'On' : 'Off'}
            onPress={() => router.push('/settings/health')}
            last
          />
        </Surface>
      </Section>

      <Section label="Reminders">
        <Surface padded={false}>
          <ListRow
            icon="bell-outline"
            title="Reminders"
            subtitle="Meals, weigh-in, water and workouts"
            onPress={() => router.push('/settings/reminders')}
            last
          />
        </Surface>
      </Section>

      <Section label="Data & backup">
        <Surface padded={false}>
          <ListRow
            icon="database-outline"
            title="Data & storage"
            subtitle="Backup, restore, export, erase"
            onPress={() => router.push('/settings/data')}
            last
          />
        </Surface>
      </Section>

      <Section label="Online features">
        <Surface padded={false}>
          <ListRow
            icon="creation"
            title="AI analysis"
            subtitle={settings.data?.aiGatewayUrl ? 'Custom gateway' : 'Photo analysis gateway'}
            onPress={() => router.push('/settings/ai')}
            last
          />
        </Surface>
      </Section>

      <Section label="About">
        <Surface padded={false}>
          <ListRow icon="information-outline" title="Version" value={Constants.expoConfig?.version ?? '—'} />
          <ListRow icon="database-outline" title="Database schema" value={`v${schemaVersion}`} />
          <ListRow
            icon="shield-lock-outline"
            title="Privacy policy"
            subtitle="Your data stays on this device unless you ask for AI analysis or a barcode lookup."
            onPress={() => router.push('/about/privacy')}
            last
          />
        </Surface>
      </Section>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  section: { gap: Space.md },
  group: { gap: Space.xl },
  field: { gap: Space.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  avatar: { width: 64, height: 64, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
});
