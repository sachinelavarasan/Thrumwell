import { toLocalDate } from '@thrumwell/db';
import { ageFromBirthYear, lengthFromCm, weightFromKg, weightTrend } from '@thrumwell/nutrition-core';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import {
  AppText,
  BentoGrid,
  Button,
  ErrorState,
  Icon,
  IconButton,
  ListRow,
  LoadingState,
  LogoTile,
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
import { formatInt, SEX_LABEL } from '@/features/profile/labels';
import { DailyPlan } from '@/features/profile/plan-card';
import { useCurrentWeightKg, useGoal, useProfile } from '@/features/profile/queries';
import { useWeighIns } from '@/features/progress/queries';
import { useReminders } from '@/features/reminders/queries';
import { useSettings } from '@/features/settings/use-settings';
import { addWidget, canAddWidget } from '@/services/today-widget';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const editGoals = () => router.push('/settings/goals');
const editDailyGoals = () => router.push('/settings/daily-goals');

/** "Ananya Rao" → "AR", "Ravi" → "R". */
function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  // Spread, so a letter made of two code units isn't cut in half.
  return picked.map((w) => [...w][0]!.toUpperCase()).join('');
}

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
              <AppText variant="h1" color="accent" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
                {initials(p.name)}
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
            <View style={styles.private}>
              <Icon name="lock-outline" size={16} color="textSecondary" />
              <AppText variant="bodySecondary" style={styles.flex}>
                Private journal
              </AppText>
            </View>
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
        <SectionHeader title="Daily plan" actionLabel="Edit targets" onAction={editGoals} />
        <DailyPlan goal={goal.data} settings={settings.data} />
      </Reveal>
    </>
  );
}

/** The two goals you meet every day. */
function DailyGoals() {
  const settings = useSettings().data;
  const steps = settings?.dailyStepsGoal ?? 0;
  const water = settings?.dailyWaterGoalMl ?? 0;
  const goalValue = (n: number, text: string) => (!settings ? '—' : n > 0 ? text : 'No goal');
  return (
    <View>
      <SectionHeader title="Daily goals" actionLabel="Edit goals" onAction={editDailyGoals} />
      <BentoGrid>
        <Tile icon="shoe-print" label="Steps a day" value={goalValue(steps, formatInt(steps))} onPress={editDailyGoals} />
        <Tile icon="cup-water" label="Water a day" value={goalValue(water, `${water / 1000} L`)} onPress={editDailyGoals} />
      </BentoGrid>
    </View>
  );
}

function Preferences() {
  const settings = useSettings().data;
  const reminders = useReminders().data;
  const gateway = useGatewayUrl();
  const profilesCtx = useOptionalProfiles();
  const count = profilesCtx?.profiles.length ?? 0;
  const on = reminders ? Object.values(reminders).filter((r) => r.enabled).length : 0;
  const units = settings
    ? [settings.weightUnit, settings.heightUnit, settings.foodUnit, settings.weekStartsOn === 1 ? 'Mon' : 'Sun'].join(' · ')
    : '—';
  return (
    <View>
      <SectionHeader title="Preferences" />
      <ListRow
        flush
        title="Reminders"
        icon="bell-outline"
        iconColor="accent"
        value={!reminders ? '—' : on > 0 ? `${on} on` : 'Off'}
        onPress={() => router.push('/settings/reminders')}
      />
      <ListRow
        flush
        title="Health Connect"
        icon="heart-pulse"
        iconColor="accent"
        value={!settings ? '—' : settings.healthConnectEnabled ? 'On' : 'Off'}
        onPress={() => router.push('/settings/health')}
      />
      <ListRow
        flush
        title="Photo analysis"
        icon="camera-outline"
        iconColor="accent"
        value={gateway === undefined ? '—' : gateway === null ? 'Not set up' : settings?.aiGatewayUrl ? 'Custom gateway' : 'On'}
        onPress={() => router.push('/settings/ai')}
      />
      <ListRow
        flush
        title="Units & calendar"
        icon="ruler"
        iconColor="accent"
        subtitle={units}
        onPress={() => router.push('/settings/units')}
      />
      {canAddWidget() ? (
        <ListRow
          flush
          title="Home screen widget"
          icon="widgets-outline"
          iconColor="accent"
          subtitle="Calories left, protein and quick logging"
          onPress={addWidget}
        />
      ) : null}
      <ListRow
        flush
        title="Profiles"
        icon="account-multiple-outline"
        iconColor="accent"
        subtitle={count > 1 ? `${profilesCtx!.activeProfile.name} · ${count}` : (profilesCtx?.activeProfile.name ?? 'Default')}
        onPress={() => router.push('/settings/profiles')}
        last
      />
    </View>
  );
}

function YourFoods() {
  const templates = useTemplates().data;
  const custom = useCustomFoods().data;
  const openFood = (tab: 'foods' | 'meals') => router.navigate({ pathname: '/food', params: { tab } });
  return (
    <View>
      <SectionHeader title="Your foods" />
      <ListRow
        flush
        title="Saved meals"
        icon="bookmark-outline"
        iconColor="accent"
        value={templates ? String(templates.length) : '—'}
        onPress={() => openFood('meals')}
      />
      <ListRow
        flush
        title="Custom foods"
        icon="silverware-fork-knife"
        iconColor="accent"
        value={custom ? String(custom.length) : '—'}
        onPress={() => openFood('foods')}
        last
      />
    </View>
  );
}

/** The backup state, loud only while there is none, and what the app does with your data. */
function YourData() {
  const { colors } = useTheme();
  const { schemaVersion } = useDatabase();
  const last = useSettings().data?.lastBackupAt;
  const done = last !== undefined && last > 0;
  return (
    <View>
      <SectionHeader title="Your data" />
      {last === undefined ? null : (
        // A new key per look: Android can lose the fill when it changes on a mounted view.
        <Surface key={done ? 'done' : 'none'} style={[styles.backup, done ? null : { backgroundColor: colors.warningMuted }]}>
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
      )}
      <View style={styles.policy}>
        <ListRow
          flush
          title="Privacy policy"
          icon="shield-check-outline"
          iconColor="accent"
          onPress={() => router.push('/about/privacy')}
          last
        />
      </View>
      <AppText variant="caption" color="textTertiary" style={styles.version}>
        Version {Constants.expoConfig?.version ?? '—'} · database v{schemaVersion}
      </AppText>
    </View>
  );
}

export default function ProfileScreen() {
  return (
    <ScreenContainer>
      <ScreenHeader title="Profile" right={<LogoTile />} />
      <YouAndPlan />
      <Reveal index={3}>
        <DailyGoals />
      </Reveal>
      <Reveal index={4}>
        <Preferences />
      </Reveal>
      <Reveal index={5}>
        <YourFoods />
      </Reveal>
      <Reveal index={6}>
        <YourData />
      </Reveal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  avatar: { width: 72, height: 72, borderRadius: Radius.lg, alignItems: 'center', justifyContent: 'center' },
  private: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  policy: { marginTop: Space.sm },
  backup: { gap: Space.lg },
  backupHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.md },
  backupActions: { flexDirection: 'row', gap: Space.md },
  version: { marginTop: Space.lg, textAlign: 'center' },
});
