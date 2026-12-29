import { toLocalDate } from '@thrumwell/db';
import { ageFromBirthYear, lengthFromCm, weightFromKg, weightTrend } from '@thrumwell/nutrition-core';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ErrorState,
  Icon,
  IconButton,
  ListRow,
  LoadingState,
  PressableScale,
  Reveal,
  SectionHeader,
  Surface,
  type IconName,
} from '@/components/ui';
import { useDatabase } from '@/database/context';
import { useOptionalProfiles } from '@/database/profiles-context';
import { dateLabel, todayLocal } from '@/features/food/format';
import { useCustomFoods, useTemplates } from '@/features/food/queries';
import { Journey } from '@/features/profile/journey';
import { ACTIVITY_LABEL, formatInt, SEX_LABEL } from '@/features/profile/labels';
import { PlanCard } from '@/features/profile/plan-card';
import { useCurrentWeightKg, useGoal, useProfile } from '@/features/profile/queries';
import { useWeighIns } from '@/features/progress/queries';
import { useReminders } from '@/features/reminders/queries';
import { useSettings } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken } from '@/theme/tokens';

const editGoals = () => router.push('/settings/goals');

/** Who you are, where you are heading, and the daily plan that gets you there. */
function YouAndPlan() {
  const { colors } = useTheme();
  const profile = useProfile();
  const goal = useGoal();
  const weight = useCurrentWeightKg();
  const weighIns = useWeighIns('', todayLocal());
  const settings = useSettings();
  if (profile.isError || goal.isError || weight.isError || weighIns.isError || settings.isError) {
    return <ErrorState title="Couldn't load your profile" message="Your data is safe on this device." />;
  }
  if (!profile.data || !goal.data || weight.data === undefined || !weighIns.data || !settings.data) return <LoadingState />;

  const p = profile.data;
  const { weightUnit: wu, heightUnit: hu } = settings.data;
  const facts = [
    SEX_LABEL[p.sex],
    `${ageFromBirthYear(p.birthYear)} years`,
    `${lengthFromCm(p.heightCm, hu)} ${hu}`,
    `${weightFromKg(weight.data, wu)} ${wu}`,
  ].join(' · ');
  const trendKg = weightTrend(weighIns.data).at(-1)?.trendKg ?? weight.data;

  return (
    <>
      <Reveal>
        <Surface style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: colors.accentMuted }]}>
            {p.name.trim() ? (
              <AppText variant="title" color="accent">
                {p.name.trim().charAt(0).toUpperCase()}
              </AppText>
            ) : (
              <Icon name="account" size={32} color="accent" />
            )}
          </View>
          <View style={styles.flex}>
            <AppText variant="h1" accessibilityRole="header" numberOfLines={2}>
              {p.name || 'You'}
            </AppText>
            <AppText variant="bodySecondary">{facts}</AppText>
            <AppText variant="caption" color="accent">
              {ACTIVITY_LABEL[p.activityLevel].label}
            </AppText>
          </View>
          <IconButton
            icon="pencil-outline"
            label="Your details"
            onPress={() => router.push('/settings/profile')}
            color="accent"
            filled
          />
        </Surface>
      </Reveal>

      <Reveal index={1}>
        <Journey goal={goal.data} currentKg={trendKg} unit={wu} onPress={editGoals} />
      </Reveal>

      <Reveal index={2}>
        <SectionHeader title="Your daily plan" actionLabel="Edit targets" onAction={editGoals} />
        <PlanCard goal={goal.data} settings={settings.data} />
      </Reveal>
    </>
  );
}

function Tile({
  icon,
  color = 'textSecondary',
  value,
  label,
  onPress,
}: {
  icon: IconName;
  color?: ColorToken;
  value: string;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      outerStyle={styles.tileSlot}
      style={[styles.tile, { backgroundColor: colors.surface }]}>
      <Icon name={icon} size={22} color={color} />
      <View>
        <AppText variant="metric" numeric numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </AppText>
        <AppText variant="bodySecondary">{label}</AppText>
      </View>
    </PressableScale>
  );
}

/** What is set up, at a glance. Colour only when something is on. */
function SetUp() {
  const settings = useSettings().data;
  const reminders = useReminders().data;
  const templates = useTemplates().data;
  const custom = useCustomFoods().data;
  const steps = settings?.dailyStepsGoal ?? 0;
  const water = settings?.dailyWaterGoalMl ?? 0;
  const health = settings?.healthConnectEnabled ?? false;
  const on = reminders ? Object.values(reminders).filter((r) => r.enabled).length : 0;
  const goalValue = (n: number, text: string) => (!settings ? '—' : n > 0 ? text : 'No goal');
  const addFood = () => router.push('/food/add');
  return (
    <View>
      <SectionHeader title="Set up" />
      <View style={styles.tiles}>
        <View style={styles.tileRow}>
          <Tile
            icon="shoe-print"
            label="Steps a day"
            value={goalValue(steps, formatInt(steps))}
            onPress={editGoals}
            {...(steps > 0 ? { color: 'activity' as const } : {})}
          />
          <Tile
            icon="cup-water"
            label="Water a day"
            value={goalValue(water, `${water / 1000} L`)}
            onPress={editGoals}
            {...(water > 0 ? { color: 'water' as const } : {})}
          />
        </View>
        <View style={styles.tileRow}>
          <Tile
            icon="bell-outline"
            label="Reminders"
            value={!reminders ? '—' : on > 0 ? `${on} on` : 'Off'}
            onPress={() => router.push('/settings/reminders')}
            {...(on > 0 ? { color: 'accent' as const } : {})}
          />
          <Tile
            icon="heart-pulse"
            label="Health Connect"
            value={!settings ? '—' : health ? 'On' : 'Off'}
            onPress={() => router.push('/settings/health')}
            {...(health ? { color: 'coral' as const } : {})}
          />
        </View>
        <View style={styles.tileRow}>
          <Tile
            icon="bookmark-outline"
            label="Saved meals"
            value={templates ? String(templates.length) : '—'}
            onPress={addFood}
          />
          <Tile
            icon="silverware-fork-knife"
            label="Custom foods"
            value={custom ? String(custom.length) : '—'}
            onPress={addFood}
          />
        </View>
      </View>
    </View>
  );
}

function Backup() {
  const { colors } = useTheme();
  const last = useSettings().data?.lastBackupAt;
  if (last === undefined) return null;
  const done = last > 0;
  return (
    <Reveal index={4}>
      <Surface style={[styles.backup, { backgroundColor: done ? colors.surface : colors.warningMuted }]}>
        <View style={styles.backupHead}>
          <Icon name={done ? 'check-circle' : 'alert-circle-outline'} color={done ? 'accent' : 'warning'} />
          <View style={styles.flex}>
            <AppText variant="h2">
              {done ? `Backed up: ${dateLabel(toLocalDate(last))}` : 'No backup saved from this phone yet'}
            </AppText>
            <AppText variant="bodySecondary" color={done ? 'textSecondary' : 'text'}>
              Your data is kept only on this phone. A backup file lets you move or recover it.
            </AppText>
          </View>
        </View>
        <View style={styles.backupActions}>
          <View style={styles.flex}>
            <Button
              label="Back up"
              icon="database-outline"
              variant={done ? 'secondary' : 'primary'}
              onPress={() => router.push('/settings/data')}
              fullWidth
            />
          </View>
          <View style={styles.flex}>
            <Button label="Restore" variant="ghost" onPress={() => router.push('/restore')} fullWidth />
          </View>
        </View>
      </Surface>
    </Reveal>
  );
}

function More() {
  const { schemaVersion } = useDatabase();
  const settings = useSettings().data;
  const profilesCtx = useOptionalProfiles();
  const count = profilesCtx?.profiles.length ?? 0;
  const units = settings
    ? [settings.weightUnit, settings.heightUnit, settings.foodUnit, settings.weekStartsOn === 1 ? 'Mon' : 'Sun'].join(' · ')
    : '—';
  return (
    <View>
      <SectionHeader title="More" />
      <Surface padded={false}>
        <ListRow title="Units & calendar" value={units} onPress={() => router.push('/settings/units')} />
        <ListRow
          title="Accounts"
          value={count > 1 ? `${profilesCtx!.activeProfile.name} · ${count}` : (profilesCtx?.activeProfile.name ?? 'Default')}
          onPress={() => router.push('/settings/profiles')}
        />
        <ListRow
          title="Photo analysis"
          value={settings?.aiGatewayUrl ? 'Custom gateway' : 'Standard gateway'}
          onPress={() => router.push('/settings/ai')}
        />
        <ListRow title="Privacy policy" onPress={() => router.push('/about/privacy')} last />
      </Surface>
      <AppText variant="caption" color="textTertiary" style={styles.version}>
        Version {Constants.expoConfig?.version ?? '—'} · database v{schemaVersion}
      </AppText>
    </View>
  );
}

export default function ProfileScreen() {
  return (
    <ScreenContainer>
      <YouAndPlan />
      <Reveal index={3}>
        <SetUp />
      </Reveal>
      <Backup />
      <Reveal index={5}>
        <More />
      </Reveal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.lg, padding: Space.xl, borderRadius: Radius.xl - 4 },
  avatar: { width: 64, height: 64, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  tiles: { gap: Space.md },
  tileRow: { flexDirection: 'row', gap: Space.md },
  tileSlot: { flex: 1 },
  tile: {
    flexGrow: 1,
    minHeight: 124,
    borderRadius: Radius.lg,
    padding: Space.lg,
    justifyContent: 'space-between',
    gap: Space.md,
  },
  backup: { gap: Space.lg },
  backupHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  backupActions: { flexDirection: 'row', gap: Space.md },
  version: { marginTop: Space.lg, textAlign: 'center' },
});
