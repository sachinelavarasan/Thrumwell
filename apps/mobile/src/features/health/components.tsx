import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, Icon, MetricCard, NutritionRing, Surface } from '@/components/ui';
import { useHealthOwnership } from '@/database/profiles-context';
import { useSettings } from '@/features/settings/use-settings';
import { useActivityDay } from '@/features/today/queries';
import { Space } from '@/theme/tokens';

import { syncedAgo } from './format';
import { useHealthStatus, useHealthSync } from './queries';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/**
 * Today's Health Connect numbers on the Activity tab, or a quiet prompt to
 * connect. Missing values say why (not synced yet / not allowed / no data)
 * instead of pretending to be zero. Active energy is informational only — it
 * is never added to burned calories or the food budget.
 */
export function HealthTodayCard({ date }: { date: string }) {
  const settings = useSettings();
  const day = useActivityDay(date);
  const status = useHealthStatus();
  const sync = useHealthSync();
  const { isOwner, owner } = useHealthOwnership();

  if (!settings.data) return null;

  if (settings.data.healthConnectEnabled && !isOwner && owner) {
    return (
      <Surface muted style={styles.prompt}>
        <View style={styles.promptHead}>
          <Icon name="heart-pulse" color="textSecondary" size={20} />
          <AppText variant="bodyStrong" style={styles.flex}>
            Health Connect is importing into {owner.name}
          </AppText>
        </View>
        <AppText variant="bodySecondary">
          Health Connect holds one set of data for the whole phone, so only one account imports it at a time.
        </AppText>
        <Button label="Health Connect settings" variant="secondary" onPress={() => router.push('/settings/health')} />
      </Surface>
    );
  }

  if (!settings.data.healthConnectEnabled) {
    return (
      <Surface muted style={styles.prompt}>
        <View style={styles.promptHead}>
          <Icon name="heart-pulse" color="accent" size={20} />
          <AppText variant="bodyStrong" style={styles.flex}>
            Import steps and workouts
          </AppText>
        </View>
        <AppText variant="bodySecondary">
          Connect Health Connect to bring in steps, distance and sessions recorded by your watch or other apps.
        </AppText>
        <Button
          label="Set up Health Connect"
          icon="heart-pulse"
          variant="secondary"
          onPress={() => router.push('/settings/health')}
        />
      </Surface>
    );
  }

  const d = day.data;
  const never = !settings.data.healthLastSyncAt;
  const granted = status.data?.granted;
  const why = (type: 'Steps' | 'Distance' | 'ActiveCaloriesBurned') =>
    never ? 'Not synced yet' : granted && !granted.has(type) ? 'Not allowed' : 'No data';

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <AppText variant="label" style={styles.flex}>
          Health Connect
        </AppText>
        <AppText variant="caption" color="textTertiary">
          {syncedAgo(settings.data.healthLastSyncAt)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Health Connect settings"
          hitSlop={10}
          onPress={() => router.push('/settings/health')}>
          <Icon name="cog-outline" size={18} color="textTertiary" />
        </Pressable>
      </View>
      {d?.steps != null && settings.data.dailyStepsGoal > 0 ? (
        <StepsGoalRing steps={d.steps} goal={settings.data.dailyStepsGoal} />
      ) : d?.steps != null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Set a daily steps goal"
          onPress={() => router.push('/settings/goals')}
          hitSlop={6}>
          <AppText variant="caption" color="accent">
            Set a daily steps goal
          </AppText>
        </Pressable>
      ) : null}
      <View style={styles.metrics}>
        <MetricCard
          label="Steps"
          value={d?.steps == null ? '—' : fmt(d.steps)}
          icon="shoe-print"
          color="activity"
          {...(d?.steps == null ? { caption: why('Steps') } : {})}
        />
        <MetricCard
          label="Distance"
          value={d?.distanceKm == null ? '—' : String(Math.round(d.distanceKm * 10) / 10)}
          unit="km"
          icon="map-marker-distance"
          color="distance"
          {...(d?.distanceKm == null ? { caption: why('Distance') } : {})}
        />
        <MetricCard
          label="Active"
          value={d?.activeKcal == null ? '—' : fmt(d.activeKcal)}
          unit="kcal"
          icon="lightning-bolt"
          color="calories"
          {...(d?.activeKcal == null ? { caption: why('ActiveCaloriesBurned') } : {})}
        />
      </View>
      <AppText variant="caption" color="textTertiary">
        Active energy is for reference and isn’t added to your burned calories or food budget.
      </AppText>
      {sync.isError ? (
        <ErrorState title="Sync failed" message={sync.error instanceof Error ? sync.error.message : undefined} />
      ) : null}
      <Button
        label={sync.isPending ? 'Syncing…' : 'Sync now'}
        icon="sync"
        variant="secondary"
        onPress={() => sync.mutate()}
        disabled={sync.isPending}
        fullWidth
      />
    </View>
  );
}

/** Today's steps against the user's own goal. */
function StepsGoalRing({ steps, goal }: { steps: number; goal: number }) {
  const pct = Math.round((steps / goal) * 100);
  const reached = steps >= goal;
  return (
    <View style={styles.goalRow}>
      <NutritionRing
        value={steps}
        target={goal}
        color={reached ? 'gold' : 'activity'}
        size={76}
        stroke={7}
        accessibilityLabel={`${fmt(steps)} of ${fmt(goal)} steps, ${pct} percent of goal`}
        center={
          <AppText variant="caption" color={reached ? 'gold' : 'text'} numeric>
            {pct}%
          </AppText>
        }
      />
      <View style={styles.flex}>
        <AppText variant="metric" numeric>
          {fmt(steps)}
        </AppText>
        <AppText variant="caption">
          {reached ? `Goal of ${fmt(goal)} steps reached` : `of ${fmt(goal)} steps · ${fmt(goal - steps)} to go`}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: Space.lg },
  flex: { flex: 1 },
  block: { gap: Space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  metrics: { flexDirection: 'row', gap: Space.lg },
  prompt: { gap: Space.md },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
