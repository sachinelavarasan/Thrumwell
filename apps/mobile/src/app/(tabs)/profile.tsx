import { toLocalDate } from '@thrumwell/db';
import { ageFromBirthYear, lengthFromCm, weightFromKg, weightTrend } from '@thrumwell/nutrition-core';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/layout/screen';
import {
  AppText,
  BentoGrid,
  Button,
  ErrorState,
  Icon,
  IconButton,
  ListRow,
  LoadingState,
  Reveal,
  SectionHeader,
  Surface,
  Tile,
} from '@/components/ui';
import { useDatabase } from '@/database/context';
import { useOptionalProfiles } from '@/database/profiles-context';
import { useGatewayUrl } from '@/features/analyze/queries';
import { dateLabel, todayLocal } from '@/features/food/format';
import { useCustomFoods, useTemplates } from '@/features/food/queries';
import { Journey, weightToGo } from '@/features/profile/journey';
import { ACTIVITY_LABEL, formatInt, SEX_LABEL } from '@/features/profile/labels';
import { PlanCard } from '@/features/profile/plan-card';
import { useCurrentWeightKg, useGoal, useProfile } from '@/features/profile/queries';
import { useWeighIns } from '@/features/progress/queries';
import { useReminders } from '@/features/reminders/queries';
import { useSettings } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const editGoals = () => router.push('/settings/goals');
const editDailyGoals = () => router.push('/settings/daily-goals');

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
  const trendKg = weightTrend(weighIns.data).at(-1)?.trendKg ?? weight.data;
  const facts = [
    SEX_LABEL[p.sex],
    `${ageFromBirthYear(p.birthYear)} years`,
    `${lengthFromCm(p.heightCm, hu)}\u00a0${hu}`,
    // With a goal weight, the line below already says where you are now.
    ...(weightToGo(goal.data, trendKg, wu) === null ? [`${weightFromKg(weight.data, wu)} ${wu}`] : []),
  ].join(' · ');

  return (
    <>
      <Reveal>
        <View style={styles.identity}>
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
            <AppText variant="bodySecondary">{ACTIVITY_LABEL[p.activityLevel].label}</AppText>
          </View>
          <IconButton
            icon="pencil-outline"
            label="Your details"
            onPress={() => router.push('/settings/profile')}
            color="accent"
            filled
          />
        </View>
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

/** What is set up, at a glance: the two goals you meet every day, then everything else as a list. */
function SetUp() {
  const settings = useSettings().data;
  const reminders = useReminders().data;
  const templates = useTemplates().data;
  const custom = useCustomFoods().data;
  const steps = settings?.dailyStepsGoal ?? 0;
  const water = settings?.dailyWaterGoalMl ?? 0;
  const on = reminders ? Object.values(reminders).filter((r) => r.enabled).length : 0;
  const goalValue = (n: number, text: string) => (!settings ? '—' : n > 0 ? text : 'No goal');
  const openFood = (tab: 'foods' | 'meals') => router.navigate({ pathname: '/food', params: { tab } });
  return (
    <View style={styles.group}>
      <View>
        <SectionHeader title="Daily goals" actionLabel="Edit goals" onAction={editDailyGoals} />
        <BentoGrid>
          <Tile
            icon="shoe-print"
            label="Steps a day"
            value={goalValue(steps, formatInt(steps))}
            onPress={editDailyGoals}
            tone={steps > 0 ? 'activity' : 'neutral'}
          />
          <Tile
            icon="cup-water"
            label="Water a day"
            value={goalValue(water, `${water / 1000} L`)}
            onPress={editDailyGoals}
            tone={water > 0 ? 'water' : 'neutral'}
          />
        </BentoGrid>
      </View>
      <Surface padded={false}>
        <ListRow
          title="Reminders"
          icon="bell-outline"
          value={!reminders ? '—' : on > 0 ? `${on} on` : 'Off'}
          onPress={() => router.push('/settings/reminders')}
        />
        <ListRow
          title="Health Connect"
          icon="heart-pulse"
          value={!settings ? '—' : settings.healthConnectEnabled ? 'On' : 'Off'}
          onPress={() => router.push('/settings/health')}
        />
        <ListRow
          title="Saved meals"
          icon="bookmark-outline"
          value={templates ? String(templates.length) : '—'}
          onPress={() => openFood('meals')}
        />
        <ListRow
          title="Custom foods"
          icon="silverware-fork-knife"
          value={custom ? String(custom.length) : '—'}
          onPress={() => openFood('foods')}
          last
        />
      </Surface>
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
            <AppText variant="h3">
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
  const gateway = useGatewayUrl();
  const profilesCtx = useOptionalProfiles();
  const count = profilesCtx?.profiles.length ?? 0;
  const units = settings
    ? [settings.weightUnit, settings.heightUnit, settings.foodUnit, settings.weekStartsOn === 1 ? 'Mon' : 'Sun'].join(' · ')
    : '—';
  return (
    <View>
      <SectionHeader title="More" />
      <Surface padded={false}>
        <ListRow title="Units & calendar" icon="ruler" value={units} onPress={() => router.push('/settings/units')} />
        <ListRow
          title="Accounts"
          icon="account-multiple-outline"
          value={count > 1 ? `${profilesCtx!.activeProfile.name} · ${count}` : (profilesCtx?.activeProfile.name ?? 'Default')}
          onPress={() => router.push('/settings/profiles')}
        />
        <ListRow
          title="Photo analysis"
          icon="camera-outline"
          value={gateway === undefined ? '—' : gateway === null ? 'Not set up' : settings?.aiGatewayUrl ? 'Custom gateway' : 'On'}
          onPress={() => router.push('/settings/ai')}
        />
        <ListRow title="Privacy policy" icon="shield-check-outline" onPress={() => router.push('/about/privacy')} last />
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
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  avatar: { width: 64, height: 64, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  group: { gap: Space.md },
  backup: { gap: Space.lg },
  backupHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  backupActions: { flexDirection: 'row', gap: Space.md },
  version: { marginTop: Space.lg, textAlign: 'center' },
});
