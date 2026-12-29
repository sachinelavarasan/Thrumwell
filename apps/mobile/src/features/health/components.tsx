import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, ErrorState, Icon, NutritionRing, Surface } from '@/components/ui';
import { useHealthOwnership } from '@/database/profiles-context';
import { useSettings } from '@/features/settings/use-settings';
import { useActivityDay } from '@/features/today/queries';
import { Space, type ColorToken } from '@/theme/tokens';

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
  const { dailyStepsGoal: steps, dailyDistanceGoalKm: distance, dailyActiveKcalGoal: active } = settings.data;

  return (
    <Surface style={styles.block}>
      <View style={styles.head}>
        <AppText variant="label" color="textSecondary" style={styles.flex}>
          Today
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Health Connect settings"
          hitSlop={10}
          onPress={() => router.push('/settings/health')}>
          <Icon name="cog-outline" size={18} color="textTertiary" />
        </Pressable>
      </View>
      <View style={styles.rings}>
        <GoalRing label="Steps" color="activity" value={d?.steps ?? null} goal={steps} format={fmt} missing={why('Steps')} />
        <GoalRing
          label="Distance"
          unit="km"
          color="distance"
          value={d?.distanceKm ?? null}
          goal={distance}
          format={(n) => String(Math.round(n * 10) / 10)}
          missing={why('Distance')}
        />
        <GoalRing
          label="Active energy"
          unit="kcal"
          color="calories"
          value={d?.activeKcal ?? null}
          goal={active}
          format={fmt}
          missing={why('ActiveCaloriesBurned')}
        />
      </View>
      {steps <= 0 || distance <= 0 || active <= 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Set daily activity goals"
          onPress={() => router.push('/settings/goals')}
          hitSlop={6}>
          <AppText variant="caption" color="accent">
            Set a goal to fill the empty rings
          </AppText>
        </Pressable>
      ) : null}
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
    </Surface>
  );
}

/** "Health Connect · Synced 5 min ago" under the Activity title, only while this account imports. */
export function HealthStatusLine() {
  const settings = useSettings().data;
  const { isOwner } = useHealthOwnership();
  if (!settings?.healthConnectEnabled || !isOwner) return null;
  return (
    <View style={styles.status}>
      <Icon name="heart-pulse" size={14} color="accent" />
      <AppText variant="caption" color="textSecondary">
        Health Connect · {syncedAgo(settings.healthLastSyncAt)}
      </AppText>
    </View>
  );
}

/** One daily value as a ring toward the user's own goal. Without a goal the ring stays empty and only the value shows. */
function GoalRing({
  label,
  unit,
  color,
  value,
  goal,
  format,
  missing,
}: {
  label: string;
  unit?: string;
  color: ColorToken;
  value: number | null;
  /** 0 = no goal. */
  goal: number;
  format: (n: number) => string;
  /** Why there is no value. */
  missing: string;
}) {
  const pct = value != null && goal > 0 ? Math.floor((value / goal) * 100) : null;
  const reached = pct != null && pct >= 100;
  const units = unit ? ` ${unit}` : '';
  const spoken =
    value == null
      ? `—, ${missing}`
      : `${format(value)}${goal > 0 ? ` of ${format(goal)}` : ''}${units}${pct != null ? `, ${pct} percent of goal` : ', no goal set'}`;
  return (
    <View style={styles.ringCol} accessible accessibilityLabel={`${label}: ${spoken}`}>
      <NutritionRing
        value={value ?? 0}
        target={goal}
        color={reached ? 'gold' : color}
        size={88}
        stroke={9}
        center={
          <AppText variant="h3" color={reached ? 'gold' : pct == null ? 'textTertiary' : 'text'} numeric>
            {pct == null ? '—' : `${pct}%`}
          </AppText>
        }
      />
      <View style={styles.ringValue}>
        <AppText variant="h2" numeric numberOfLines={1}>
          {value == null ? '—' : format(value)}
        </AppText>
        {unit && value != null ? <AppText variant="caption">{unit}</AppText> : null}
      </View>
      <AppText variant="caption" color="textSecondary" align="center">
        {label}
      </AppText>
      {value == null ? (
        <AppText variant="caption" color="textTertiary" align="center">
          {missing}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rings: { flexDirection: 'row', gap: Space.sm },
  ringCol: { flex: 1, alignItems: 'center', gap: Space.xs },
  ringValue: { flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: Space.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: Space.xs, marginTop: -Space.sm },
  flex: { flex: 1 },
  block: { gap: Space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  prompt: { gap: Space.md },
  promptHead: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
});
