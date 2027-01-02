import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import {
  AppText,
  Button,
  FeatureCard,
  Icon,
  NutritionRing,
  ProgressBar,
  Surface,
} from "@/components/ui";
import { useHealthOwnership } from "@/database/profiles-context";
import { useSettings } from "@/features/settings/use-settings";
import { useActivityDay } from "@/features/today/queries";
import { useTheme } from "@/theme/theme-provider";
import { Radius, Space, TouchTarget } from "@/theme/tokens";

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
  const { colors } = useTheme();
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
          profile imports it at a time.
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
    <FeatureCard>
      <View style={styles.head}>
        <View style={styles.flex}>
          <AppText variant="h3" color="onFeature" accessibilityRole="header">
            Daily movement
          </AppText>
          <HealthStatusLine />
        </View>
        {enabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={sync.isPending ? "Syncing" : "Sync now"}
            accessibilityState={{
              disabled: sync.isPending,
              busy: sync.isPending,
            }}
            disabled={sync.isPending}
            onPress={() => sync.mutate()}
            style={({ pressed }) => [
              styles.sync,
              {
                backgroundColor: colors.featureRaised,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            {sync.isPending ? (
              <ActivityIndicator color={colors.lime} />
            ) : (
              <Icon name="sync" color="lime" />
            )}
          </Pressable>
        ) : null}
      </View>
      <StepsRing value={d?.steps ?? null} goal={steps} missing={why("Steps")} />
      <View style={styles.pair}>
        <GoalStat
          label="Distance"
          unit="km"
          value={d?.distanceKm ?? null}
          goal={distance}
          format={(n) => String(Math.round(n * 10) / 10)}
          missing={why("Distance")}
        />
        <GoalStat
          label="Active energy"
          unit="kcal"
          value={d?.activeKcal ?? null}
          goal={active}
          format={fmt}
          missing={why("ActiveCaloriesBurned")}
        />
      </View>
      <AppText variant="caption" color="onFeatureMuted" align="center">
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
          <AppText variant="label" color="lime" align="center">
            Set your missing daily goals
          </AppText>
        </Pressable>
      ) : null}
      {sync.isError ? (
        <AppText
          variant="bodySecondary"
          color="featureWarning"
          align="center"
          accessibilityLiveRegion="polite"
        >
          Sync failed.{" "}
          {sync.error instanceof Error ? sync.error.message : "Try again."}
        </AppText>
      ) : null}
    </FeatureCard>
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

/** "Health Connect · Synced 5 min ago" on the dark card, only while this account imports. */
function HealthStatusLine() {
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
      <AppText variant="caption" color="onFeatureMuted">
        Health Connect · {syncedAgo(settings.healthLastSyncAt)}
      </AppText>
      <Icon name="chevron-right" size={14} color="onFeatureMuted" />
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
  return (
    <View
      style={styles.center}
      accessible
      accessibilityLabel={`Steps: ${spokenValue(value, goal, fmt, "", missing)}`}
    >
      <NutritionRing
        value={value ?? 0}
        target={goal}
        color="lime"
        track="featureLine"
        endDot="feature"
        size={188}
        stroke={12}
        center={
          <View style={styles.center}>
            <AppText
              variant="display"
              color="onFeature"
              numeric
              maxFontSizeMultiplier={1.1}
            >
              {value == null ? "—" : fmt(value)}
            </AppText>
            <AppText
              variant="bodyStrong"
              color="lime"
              align="center"
              maxFontSizeMultiplier={1.1}
            >
              {value != null && goal > 0 && value >= goal
                ? "Goal reached"
                : "steps"}
            </AppText>
            <AppText
              variant="bodySecondary"
              color="onFeatureMuted"
              numeric
              align="center"
              maxFontSizeMultiplier={1.1}
            >
              {value == null
                ? missing
                : goal > 0
                  ? `of ${fmt(goal)}`
                  : "No goal set"}
            </AppText>
          </View>
        }
      />
    </View>
  );
}

/** A figure under the ring, with its goal and a bar when there is one. */
function GoalStat({
  label,
  unit,
  value,
  goal,
  format,
  missing,
}: {
  label: string;
  unit: string;
  value: number | null;
  /** 0 = no goal. */
  goal: number;
  format: (n: number) => string;
  /** Why there is no value. */
  missing: string;
}) {
  return (
    <View
      style={styles.goal}
      accessible
      accessibilityLabel={`${label}: ${spokenValue(value, goal, format, unit, missing)}`}
    >
      <View style={styles.goalValue}>
        <AppText variant="h2" color="onFeature" numeric>
          {value == null ? "—" : format(value)}
        </AppText>
        {value == null ? null : (
          <AppText variant="bodySecondary" color="onFeatureMuted" numeric>
            {goal > 0 ? `of ${format(goal)} ${unit}` : unit}
          </AppText>
        )}
      </View>
      <AppText
        variant="bodySecondary"
        color="onFeatureMuted"
        align="center"
        style={styles.stretch}
      >
        {value == null ? `${label} · ${missing}` : label}
      </AppText>
      {goal > 0 && value != null ? (
        <View style={styles.bar}>
          <ProgressBar
            value={value}
            target={goal}
            color="lime"
            track="featureLine"
            height={6}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: "center" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.md,
    minHeight: TouchTarget,
  },
  sync: {
    width: TouchTarget,
    height: TouchTarget,
    borderRadius: Radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  // One above the other when large text leaves no room side by side.
  pair: { flexDirection: "row", flexWrap: "wrap", gap: Space.lg },
  goal: { flexGrow: 1, flexBasis: 130, alignItems: "center", gap: 2 },
  goalValue: { flexDirection: "row", alignItems: "baseline", gap: Space.xs },
  bar: { alignSelf: "stretch", marginTop: Space.xs },
  // Full width: sized to its own text, Android can round down and drop the last word.
  stretch: { alignSelf: "stretch" },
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
