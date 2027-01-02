import {
  weekStartOf,
  type RecentMoves,
  type WorkoutSummary,
} from "@thrumwell/db";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import {
  ActivityHeatmap,
  BarChart,
  type HeatmapDay,
} from "@/components/charts/charts";
import {
  AppText,
  Button,
  ErrorState,
  LoadingState,
  Reveal,
  SectionHeader,
  StatRow,
  Surface,
} from "@/components/ui";
import { DateSelector } from "@/features/calendar/date-selector";
import { MonthGrid } from "@/features/calendar/month-grid";
import { dateLabel, shiftDate, todayLocal } from "@/features/food/format";
import {
  HealthStatusLine,
  HealthTodayCard,
} from "@/features/health/components";
import { shortDate, weekday } from "@/features/progress/format";
import { useSettings } from "@/features/settings/use-settings";
import {
  useActivityRange,
  useRecentMoves,
  useWorkoutDistance,
} from "@/features/today/queries";
import { TrackCard } from "@/features/tracking/track-card";
import { WorkoutList } from "@/features/workouts/components";
import { LiveWorkoutCard } from "@/features/workouts/live-card";
import {
  formatDuration,
  monthLabel,
  monthOf,
  monthRange,
} from "@/features/workouts/format";
import {
  useWeeklyTotals,
  useWorkoutsBetween,
  useWorkoutsOnDate,
} from "@/features/workouts/queries";
import { Space } from "@/theme/tokens";

import { DistanceTrend, LastMove } from "./overview";

const openWorkout = (id: string) =>
  router.push({ pathname: "/workout/[workoutId]", params: { workoutId: id } });

const Failed = () => (
  <ErrorState
    title="Couldn't load your workouts"
    message="Your data is safe on this device. Try again."
  />
);

function LogButtons({ date }: { date: string }) {
  const log = (kind: "strength" | "cardio") =>
    router.push({ pathname: `/workout/${kind}`, params: { date } });
  return (
    <View style={styles.actions}>
      <View style={styles.flex}>
        <Button
          label="Log strength"
          icon="dumbbell"
          variant="secondary"
          onPress={() => log("strength")}
          fullWidth
        />
      </View>
      <View style={styles.flex}>
        <Button
          label="Log cardio"
          icon="run"
          variant="secondary"
          onPress={() => log("cardio")}
          fullWidth
        />
      </View>
    </View>
  );
}

/** Workouts, time and distance of a period, set straight on the page. */
function Totals({
  workouts,
  from,
  to,
}: {
  workouts: readonly WorkoutSummary[];
  from: string;
  to: string;
}) {
  const distance = useWorkoutDistance(from, to).data;
  return (
    <StatRow
      items={[
        {
          label: "Workouts",
          value: String(workouts.length),
          icon: "dumbbell",
          color: "activity",
        },
        {
          label: "Time",
          value: formatDuration(
            workouts.reduce((s, w) => s + (w.durationMin ?? 0), 0),
          ),
          icon: "timer-outline",
          color: "activity",
        },
        {
          label: "Distance",
          value:
            distance === undefined
              ? "—"
              : String(Math.round(distance * 10) / 10),
          unit: "km",
          icon: "map-marker-distance",
          color: "distance",
        },
      ]}
    />
  );
}

const Estimates = () => (
  <AppText variant="caption">
    Burned calories are estimates and are not added to your food budget.
  </AppText>
);

// ───────────────────────────── today ─────────────────────────────

export function TodaySection() {
  const today = todayLocal();
  const moves = useRecentMoves();
  const workouts = useWorkoutsOnDate(today);
  if (moves.isError || workouts.isError) return <Failed />;
  if (moves.data === undefined || !workouts.data) return <LoadingState />;

  // The last walk or run has its own card, so it isn't listed again.
  const last = moves.data?.sessions[0];
  const lastIsToday = last?.localDate === today;
  const listed = workouts.data.filter((w) => w.id !== last?.workoutId);
  return (
    <>
      <HealthStatusLine />
      <Reveal index={0}>
        <HealthTodayCard date={today} />
      </Reveal>
      <Reveal index={1}>
        <TrackCard />
      </Reveal>
      {moves.data ? (
        <Reveal index={2}>
          <LastMove moves={moves.data} today={today} onOpen={openWorkout} />
        </Reveal>
      ) : null}
      <Reveal index={3}>
        <SectionHeader
          title={
            !lastIsToday
              ? "Today's workouts"
              : listed.length > 0
                ? "Also today"
                : "Log a workout"
          }
        />
        <View style={styles.section}>
          {listed.length > 0 ? (
            <WorkoutList workouts={listed} onOpen={openWorkout} />
          ) : lastIsToday ? null : (
            <AppText variant="bodySecondary">No workouts yet today.</AppText>
          )}
          <LiveWorkoutCard />
          <LogButtons date={today} />
          <Button
            label="Routines"
            icon="clipboard-list-outline"
            variant="secondary"
            onPress={() => router.push("/workout/routines")}
            fullWidth
          />
          <Estimates />
        </View>
      </Reveal>
    </>
  );
}

// ───────────────────────────── week ─────────────────────────────

export function WeekSection() {
  const today = todayLocal();
  const settings = useSettings().data;
  const startsOn = settings?.weekStartsOn ?? 1;
  const stepsGoal = settings?.dailyStepsGoal ?? 0;
  const [day, setDay] = useState(today);
  const from = weekStartOf(day, startsOn);
  const to = shiftDate(from, 6);
  const workouts = useWorkoutsBetween(from, to);
  const dates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => shiftDate(from, i)),
    [from],
  );
  const activity = useActivityRange(dates);

  const steps = (activity.data ?? []).map((d) => ({
    label: weekday(d.localDate).slice(0, 2),
    detailLabel: shortDate(d.localDate),
    value: d.localDate <= today ? (d.steps ?? 0) : 0,
  }));
  return (
    <>
      <DateSelector value={from} onChange={setDay} unit="week" />
      {workouts.isError ? (
        <Failed />
      ) : !workouts.data ? (
        <LoadingState />
      ) : (
        <>
          <Totals workouts={workouts.data} from={from} to={to} />
          <View>
            <SectionHeader title="Steps" />
            {steps.some((s) => s.value > 0) ? (
              <Surface style={styles.chart}>
                <BarChart
                  data={steps}
                  color="activity"
                  unit="steps"
                  target={stepsGoal > 0 ? stepsGoal : null}
                  highlight={
                    dates.includes(today) ? dates.indexOf(today) : undefined
                  }
                  accessibilityLabel={`Steps: ${steps.map((s) => `${s.label} ${s.value}`).join(", ")}`}
                />
                {stepsGoal > 0 ? (
                  <AppText variant="caption">
                    Line: your goal of {stepsGoal.toLocaleString("en-US")}{" "}
                    steps.
                  </AppText>
                ) : null}
              </Surface>
            ) : (
              <AppText variant="bodySecondary">
                No step data for this week.
              </AppText>
            )}
          </View>
          <View>
            <SectionHeader title="Workouts" />
            {workouts.data.length > 0 ? (
              <WorkoutList
                workouts={workouts.data}
                onOpen={openWorkout}
                withDate
              />
            ) : (
              <AppText variant="bodySecondary">No workouts this week.</AppText>
            )}
          </View>
          <Estimates />
        </>
      )}
    </>
  );
}

// ───────────────────────────── month ─────────────────────────────

/** Rows of the month's list before "Show all". */
const LISTED = 6;

export function MonthSection() {
  const today = todayLocal();
  const [month, setMonth] = useState(monthOf(today));
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const { from, to } = monthRange(month);
  const workouts = useWorkoutsBetween(from, to);
  const moves = useRecentMoves().data;
  const marked = useMemo(
    () => new Set((workouts.data ?? []).map((w) => w.localDate)),
    [workouts.data],
  );

  const show = (ym: string) => {
    setMonth(ym);
    setPicked(null);
    setAll(false);
  };
  const inView = (workouts.data ?? []).filter(
    (w) => picked === null || w.localDate === picked,
  );
  const listed = all || picked ? inView : inView.slice(0, LISTED);
  return (
    <>
      <DateSelector value={month} onChange={show} unit="month" />
      {workouts.isError ? (
        <Failed />
      ) : !workouts.data ? (
        <LoadingState />
      ) : (
        <>
          <Surface style={styles.calendar}>
            <MonthGrid
              month={month}
              value={picked}
              marks={{ days: marked, color: "activity", label: "has workouts" }}
              onPick={(d) => setPicked(d === picked ? null : d)}
            />
          </Surface>
          <Totals workouts={workouts.data} from={from} to={to} />
          <View>
            <SectionHeader
              title={picked ? dateLabel(picked, today) : "Workouts"}
              actionLabel={
                picked
                  ? "Whole month"
                  : inView.length > listed.length
                    ? `Show all ${inView.length}`
                    : undefined
              }
              onAction={() => (picked ? setPicked(null) : setAll(true))}
            />
            <View style={styles.section}>
              {listed.length > 0 ? (
                <WorkoutList
                  workouts={listed}
                  onOpen={openWorkout}
                  withDate={!picked}
                />
              ) : (
                <AppText variant="bodySecondary">
                  {picked
                    ? "No workouts on this day."
                    : `No workouts in ${monthLabel(month)}.`}
                </AppText>
              )}
              {picked ? <LogButtons date={picked} /> : null}
            </View>
          </View>
          <Trends today={today} moves={moves ?? null} />
        </>
      )}
    </>
  );
}

const WEEKS = 8;
const HEATMAP_WEEKS = 10;

function heatLevel(
  workouts: number,
  minutes: number,
  steps: number,
): HeatmapDay["level"] {
  if (workouts >= 2 || minutes > 45 || steps >= 10000) return 3;
  if (workouts >= 1 || minutes >= 20 || steps >= 7500) return 2;
  return minutes > 0 || steps >= 3000 ? 1 : 0;
}

/** The longer view. Always up to today, whichever month is open, and titled so. */
function Trends({
  today,
  moves,
}: {
  today: string;
  moves: RecentMoves | null;
}) {
  const startsOn = useSettings().data?.weekStartsOn ?? 1;
  const weekly = useWeeklyTotals(WEEKS, today, startsOn).data ?? [];
  const dates = useMemo(() => {
    const first = shiftDate(
      weekStartOf(today, startsOn),
      -(HEATMAP_WEEKS - 1) * 7,
    );
    return Array.from({ length: HEATMAP_WEEKS * 7 }, (_, i) =>
      shiftDate(first, i),
    );
  }, [today, startsOn]);
  const activity = useActivityRange(dates).data;
  const heat: HeatmapDay[] = useMemo(
    () =>
      (activity ?? []).map((d) => {
        const steps = d.steps ?? 0;
        const minutes = d.workoutMinutes;
        const parts = [
          d.workouts > 0 &&
            `${d.workouts} workout${d.workouts === 1 ? "" : "s"}${minutes > 0 ? ` (${minutes} min)` : ""}`,
          steps > 0 && `${steps.toLocaleString("en-US")} steps`,
        ].filter(Boolean);
        return {
          localDate: d.localDate,
          level: heatLevel(d.workouts, minutes, steps),
          summary: `${shortDate(d.localDate)} · ${parts.length > 0 ? parts.join(" · ") : "No activity logged"}`,
        };
      }),
    [activity],
  );
  const chart = weekly.map((w) => ({
    label: `${Number(w.weekStart.slice(8))}/${Number(w.weekStart.slice(5, 7))}`,
    detailLabel: `Week of ${shortDate(w.weekStart)}`,
    value: w.minutes,
  }));
  return (
    <>
      {moves && moves.sessions.length > 1 ? (
        <DistanceTrend moves={moves} />
      ) : null}
      {chart.some((c) => c.value > 0) ? (
        <View>
          <SectionHeader title={`Last ${WEEKS} weeks`} />
          <Surface style={styles.chart}>
            <AppText variant="bodySecondary">Workout minutes a week</AppText>
            <BarChart
              data={chart}
              unit="min"
              highlight={chart.length - 1}
              accessibilityLabel={`Workout minutes for the last ${WEEKS} weeks: ${chart.map((c) => c.value).join(", ")}`}
            />
            <AppText variant="caption">
              Workouts without a duration aren’t counted here.
            </AppText>
          </Surface>
        </View>
      ) : null}
      {heat.some((d) => d.level > 0) ? (
        <View>
          <SectionHeader title={`Last ${HEATMAP_WEEKS} weeks`} />
          <Surface>
            <ActivityHeatmap
              days={heat}
              startsOn={startsOn}
              today={today}
              accessibilityLabel={`Activity consistency over the last ${HEATMAP_WEEKS} weeks`}
            />
          </Surface>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: "row", gap: Space.md },
  section: { gap: Space.lg },
  chart: { gap: Space.md },
  calendar: { paddingHorizontal: Space.sm },
});
