import { weekStartOf } from '@thrumwell/db';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { BarChart } from '@/components/charts/charts';
import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { AppText, Button, EmptyState, ErrorState, IconButton, LoadingState, Reveal, SectionHeader, Surface } from '@/components/ui';
import { DistanceTrend, Fact, LastMove } from '@/features/activity/overview';
import { shiftDate, todayLocal } from '@/features/food/format';
import { HealthStatusLine, HealthTodayCard } from '@/features/health/components';
import { shortDate, weekday } from '@/features/progress/format';
import { useSettings } from '@/features/settings/use-settings';
import { useActivityRange, useRecentMoves, useWorkoutDistance } from '@/features/today/queries';
import { TrackCard } from '@/features/tracking/track-card';
import { WorkoutList } from '@/features/workouts/components';
import { formatDuration } from '@/features/workouts/format';
import { useRecentWorkouts, useWeeklyTotals } from '@/features/workouts/queries';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

/** Workouts listed under "This week"; the rest are in the history. */
const LISTED = 5;

export default function ActivityScreen() {
  const { colors } = useTheme();
  const today = todayLocal();
  const settings = useSettings().data;
  const startsOn = settings?.weekStartsOn ?? 1;
  const stepsGoal = settings?.dailyStepsGoal ?? 0;
  const weekStart = weekStartOf(today, startsOn);
  const weekly = useWeeklyTotals(1, today, startsOn);
  const recent = useRecentWorkouts(LISTED);
  const moves = useRecentMoves();
  const distance = useWorkoutDistance(weekStart, shiftDate(weekStart, 6));

  const weekDates = useMemo(() => Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i)), [weekStart]);
  const weekActivity = useActivityRange(weekDates);

  const open = (id: string) => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: id } });
  const log = (kind: 'strength' | 'cardio') => router.push({ pathname: `/workout/${kind}`, params: { date: today } });

  const thisWeek = weekly.data?.[0];
  const listed = (recent.data ?? []).filter((w) => w.localDate >= weekStart);
  const stepsData = (weekActivity.data ?? []).map((d) => ({
    label: weekday(d.localDate).slice(0, 2),
    detailLabel: shortDate(d.localDate),
    value: d.localDate <= today ? (d.steps ?? 0) : 0,
  }));
  const hasSteps = stepsData.some((s) => s.value > 0);

  return (
    <ScreenContainer>
      <ScreenHeader
        title="Activity"
        right={<IconButton icon="book-open-variant" label="Exercise library" onPress={() => router.push('/exercise')} />}
      />
      <HealthStatusLine />

      {weekly.isError || recent.isError || moves.isError ? (
        <ErrorState title="Couldn't load your workouts" message="Your data is safe on this device. Try again." />
      ) : !weekly.data || !recent.data || moves.data === undefined ? (
        <LoadingState />
      ) : (
        <>
          <Reveal index={0}>
            <HealthTodayCard date={today} />
          </Reveal>

          <Reveal index={1}>
            <TrackCard />
          </Reveal>

          {moves.data ? (
            <>
              <LastMove moves={moves.data} today={today} onOpen={open} />
              {moves.data.sessions.length > 1 ? (
                <Reveal index={2}>
                  <DistanceTrend moves={moves.data} />
                </Reveal>
              ) : null}
            </>
          ) : null}

          <Reveal index={3}>
            <SectionHeader title="This week" actionLabel="All history" onAction={() => router.push('/workout/history')} />
            <Surface style={styles.block}>
              <View style={styles.row}>
                <Fact label="Workouts" value={String(thisWeek?.workouts ?? 0)} />
                <Fact label="Time" value={formatDuration(thisWeek?.minutes)} />
                <Fact label="Distance" value={distance.data === undefined ? '—' : String(Math.round(distance.data * 10) / 10)} unit="km" />
              </View>
              {hasSteps ? (
                <View style={[styles.chart, { borderTopColor: colors.border }]}>
                  <AppText variant="caption">Steps</AppText>
                  <BarChart
                    data={stepsData}
                    color="activity"
                    unit="steps"
                    target={stepsGoal > 0 ? stepsGoal : null}
                    highlight={weekDates.indexOf(today)}
                    accessibilityLabel={`Steps this week: ${stepsData.map((s) => `${s.label} ${s.value}`).join(', ')}`}
                  />
                  {stepsGoal > 0 ? (
                    <AppText variant="caption" color="textTertiary">
                      Dashed line: your goal of {stepsGoal.toLocaleString('en-US')} steps.
                    </AppText>
                  ) : null}
                </View>
              ) : null}
            </Surface>
          </Reveal>

          <Reveal index={4}>
            <SectionHeader title="Recent workouts" />
            <View style={styles.section}>
              {listed.length > 0 ? (
                <WorkoutList workouts={listed} onOpen={open} withDate />
              ) : recent.data.length > 0 ? (
                <AppText variant="bodySecondary">No workouts yet this week.</AppText>
              ) : (
                <EmptyState
                  icon="dumbbell"
                  title="No workouts yet"
                  message="Log a strength session or some cardio to start your history and personal records."
                />
              )}
              <View style={styles.actions}>
                <View style={styles.flex}>
                  <Button label="Log strength" icon="dumbbell" variant="secondary" onPress={() => log('strength')} fullWidth />
                </View>
                <View style={styles.flex}>
                  <Button label="Log cardio" icon="run" variant="secondary" onPress={() => log('cardio')} fullWidth />
                </View>
              </View>
              <AppText variant="caption">Burned calories are estimates and are not added to your food budget.</AppText>
            </View>
          </Reveal>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: Space.sm },
  actions: { flexDirection: 'row', gap: Space.md },
  section: { gap: Space.lg },
  block: { gap: Space.lg },
  chart: { gap: Space.sm, paddingTop: Space.lg, borderTopWidth: StyleSheet.hairlineWidth },
});
