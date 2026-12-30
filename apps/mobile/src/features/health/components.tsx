import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Button,
  ErrorState,
  Icon,
  NutritionRing,
  ProgressBar,
  Surface,
  type IconName,
} from "@/components/ui";
import { useHealthOwnership } from "@/database/profiles-context";
import { useSettings } from "@/features/settings/use-settings";
import { useActivityDay } from "@/features/today/queries";
import { Space, type ColorToken } from "@/theme/tokens";

import { syncedAgo } from "./format";
import { useHealthStatus, useHealthSync } from "./queries";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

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
          Health Connect holds one set of data for the whole phone, so only one
          account imports it at a time.
        </AppText>
        <Button
          label="Health Connect settings"
          variant="secondary"
          onPress={() => router.push("/settings/health")}
        />
      </Surface>
    );
  }

  const d = day.data;
  const enabled = settings.data.healthConnectEnabled;
  // Values imported earlier still count after the connection is turned off.
  const hasData = d != null && (d.steps != null || d.activeKcal != null);
  if (!enabled && !hasData) return <ConnectPrompt />;

  const never = enabled && !settings.data.healthLastSyncAt;
  const granted = status.data?.granted;
  const why = (type: "Steps" | "Distance" | "ActiveCaloriesBurned") =>
    never
      ? "Not synced yet"
      : enabled && granted && !granted.has(type)
        ? "Not allowed"
        : "No data";
  const {
    dailyStepsGoal: steps,
    dailyDistanceGoalKm: distance,
    dailyActiveKcalGoal: active,
  } = settings.data;

  return (
    <Surface hero style={styles.block}>
      <View style={styles.day}>
        <StepsRing
          value={d?.steps ?? null}
          goal={steps}
          missing={why("Steps")}
        />
        <View style={styles.side}>
          <GoalBar
            label="Distance"
            unit="km"
            icon="map-marker-distance"
            color="distance"
            value={d?.distanceKm ?? null}
            goal={distance}
            format={(n) => String(Math.round(n * 10) / 10)}
            missing={why("Distance")}
          />
          <GoalBar
            label="Active energy"
            unit="kcal"
            icon="fire"
            color="calories"
            value={d?.activeKcal ?? null}
            goal={active}
            format={fmt}
            missing={why("ActiveCaloriesBurned")}
          />
        </View>
      </View>
      <AppText variant="caption">
        Active energy is for reference and isn’t added to your burned calories
        or food budget.
      </AppText>
      {steps <= 0 || distance <= 0 || active <= 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Set daily activity goals"
          onPress={() => router.push("/settings/daily-goals")}
          hitSlop={12}
        >
          <AppText variant="bodySecondary" color="accent">
            Set your missing daily goals
          </AppText>
        </Pressable>
      ) : null}
      {sync.isError ? (
        <ErrorState
          title="Sync failed"
          message={sync.error instanceof Error ? sync.error.message : undefined}
        />
      ) : null}
      {enabled ? (
        <Button
          label={sync.isPending ? "Syncing…" : "Sync now"}
          icon="sync"
          variant="secondary"
          onPress={() => sync.mutate()}
          disabled={sync.isPending}
          fullWidth
        />
      ) : null}
    </Surface>
  );
}

function ConnectPrompt() {
  return (
    <Surface muted padded={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Set up Health Connect"
        accessibilityHint="Imports steps, distance and workouts from your watch or other apps"
        onPress={() => router.push("/settings/health")}
        style={({ pressed }) => [
          styles.connect,
          { opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Icon name="heart-pulse" color="accent" />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Connect Health Connect</AppText>
          <AppText variant="bodySecondary">
            Bring in steps and workouts from your watch or other apps.
          </AppText>
        </View>
        <Icon name="chevron-right" color="textTertiary" />
      </Pressable>
    </Surface>
  );
}

/** "Health Connect · Synced 5 min ago" above today's numbers, only while this account imports. */
export function HealthStatusLine() {
  const settings = useSettings().data;
  const { isOwner } = useHealthOwnership();
  if (!settings?.healthConnectEnabled || !isOwner) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens Health Connect settings"
      hitSlop={12}
      onPress={() => router.push("/settings/health")}
      style={styles.status}
    >
      <Icon name="heart-pulse" size={14} color="accent" />
      <AppText variant="caption">
        Health Connect · {syncedAgo(settings.healthLastSyncAt)}
      </AppText>
      <Icon name="chevron-right" size={14} color="textTertiary" />
    </Pressable>
  );
}

/** How a value is spoken, with its goal when there is one. */
function spokenValue(
  value: number | null,
  goal: number,
  format: (n: number) => string,
  unit: string,
  missing: string,
): string {
  if (value == null) return `—, ${missing}`;
  const units = unit ? ` ${unit}` : "";
  if (goal <= 0) return `${format(value)}${units}, no goal set`;
  return `${format(value)} of ${format(goal)}${units}, ${Math.floor((value / goal) * 100)} percent of goal`;
}

/** Steps toward the user's own goal. Without a goal the ring stays empty and only the count shows. */
function StepsRing({
  value,
  goal,
  missing,
}: {
  value: number | null;
  goal: number;
  missing: string;
}) {
  const reached = value != null && goal > 0 && value >= goal;
  return (
    <View
      accessible
      accessibilityLabel={`Steps: ${spokenValue(value, goal, fmt, "", missing)}`}
    >
      <NutritionRing
        value={value ?? 0}
        target={goal}
        color={reached ? "gold" : "activity"}
        size={148}
        stroke={13}
        center={
          <View style={styles.center}>
            <Icon
              name="shoe-print"
              size={18}
              color={reached ? "gold" : "activity"}
            />
            <AppText variant="h1" numeric maxFontSizeMultiplier={1.2}>
              {value == null ? "—" : fmt(value)}
            </AppText>
            <AppText
              variant="caption"
              align="center"
              maxFontSizeMultiplier={1.2}
            >
              {value == null ? missing : goal > 0 ? `of ${fmt(goal)}` : "steps"}
            </AppText>
          </View>
        }
      />
    </View>
  );
}

function GoalBar({
  label,
  unit,
  icon,
  color,
  value,
  goal,
  format,
  missing,
}: {
  label: string;
  unit: string;
  icon: IconName;
  color: ColorToken;
  value: number | null;
  /** 0 = no goal. */
  goal: number;
  format: (n: number) => string;
  /** Why there is no value. */
  missing: string;
}) {
  const reached = value != null && goal > 0 && value >= goal;
  return (
    <View
      style={styles.goal}
      accessible
      accessibilityLabel={`${label}: ${spokenValue(value, goal, format, unit, missing)}`}
    >
      <View style={styles.goalHead}>
        <Icon name={icon} size={14} color={color} />
        <AppText variant="caption" style={styles.flex}>
          {label}
        </AppText>
      </View>
      <View style={styles.goalValue}>
        <AppText variant="metric" numeric>
          {value == null ? "—" : format(value)}
        </AppText>
        <AppText variant="caption" numeric style={styles.shrink}>
          {value == null
            ? missing
            : goal > 0
              ? `/ ${format(goal)} ${unit}`
              : unit}
        </AppText>
      </View>
      {goal > 0 ? (
        <ProgressBar
          value={value ?? 0}
          target={goal}
          color={reached ? "gold" : color}
          height={6}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { alignItems: "center" },
  block: { gap: Space.lg },
  // The numbers drop below the ring when large text leaves them no room.
  day: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: Space.xl,
  },
  side: { flexGrow: 1, flexBasis: 130, gap: Space.lg },
  goal: { gap: Space.xs },
  goalHead: { flexDirection: "row", alignItems: "center", gap: Space.xs },
  goalValue: { flexDirection: "row", alignItems: "baseline", gap: Space.xs },
  status: { flexDirection: "row", alignItems: "center", gap: Space.xs },
  connect: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.md,
    padding: Space.lg,
  },
  prompt: { gap: Space.md },
  promptHead: { flexDirection: "row", alignItems: "center", gap: Space.sm },
});
