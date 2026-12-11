import { weekStartOf } from '@thrumwell/db';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActivityHeatmap, BarChart, type HeatmapDay } from '@/components/charts/charts';
import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  MetricCard,
  SectionHeader,
  Surface,
} from '@/components/ui';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { HealthTodayCard } from '@/features/health/components';
import { shortDate, weekday } from '@/features/progress/format';
import { useSettings } from '@/features/settings/use-settings';
import { TrackCard } from '@/features/tracking/track-card';
import { useActivityRange } from '@/features/today/queries';
import { ActivityCalendar } from '@/features/workouts/activity-calendar';
import { WorkoutList } from '@/features/workouts/components';
import { formatDuration, monthOf, monthRange } from '@/features/workouts/format';
import { useRecentWorkouts, useWeeklyTotals, useWorkoutDays, useWorkoutsOnDate } from '@/features/workouts/queries';
import { Space } from '@/theme/tokens';

const WEEKS = 8;
const HEATMAP_WEEKS = 10;

export default function ActivityScreen() {
  const today = todayLocal();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const range = monthRange(month);

  const settings = useSettings().data;
  const startsOn = settings?.weekStartsOn ?? 1;
  const stepsGoal = settings?.dailyStepsGoal ?? 0;
  const weekly = useWeeklyTotals(WEEKS, today, startsOn);
  const days = useWorkoutDays(range.from, range.to);
  const onDate = useWorkoutsOnDate(selected);
  const recent = useRecentWorkouts(5);

  const weekDates = useMemo(() => {
    const start = weekStartOf(today, startsOn);
    return Array.from({ length: 7 }, (_, i) => shiftDate(start, i));
  }, [today, startsOn]);
  const weekActivity = useActivityRange(weekDates);

  const heatmapDates = useMemo(() => {
    const currentWeekStart = weekStartOf(today, startsOn);
    const first = shiftDate(currentWeekStart, -(HEATMAP_WEEKS - 1) * 7);
    return Array.from({ length: HEATMAP_WEEKS * 7 }, (_, i) => shiftDate(first, i));
  }, [today, startsOn]);
  const heatmapActivity = useActivityRange(heatmapDates);

  const marked = useMemo(() => new Set((days.data ?? []).map((d) => d.localDate)), [days.data]);
  const open = (id: string) => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: id } });
  const log = (kind: 'strength' | 'cardio') => router.push({ pathname: `/workout/${kind}`, params: { date: selected } });

  const thisWeek = weekly.data?.[weekly.data.length - 1];
  const chart = (weekly.data ?? []).map((w) => ({
    label: `${Number(w.weekStart.slice(8))}/${Number(w.weekStart.slice(5, 7))}`,
    detailLabel: `Week of ${shortDate(w.weekStart)}`,
    value: w.minutes,
  }));

  const stepsData = (weekActivity.data ?? []).map((d) => ({
    label: weekday(d.localDate).slice(0, 2),
    detailLabel: shortDate(d.localDate),
    value: d.localDate <= today ? (d.steps ?? 0) : 0,
  }));
  const hasSteps = stepsData.some((s) => s.value > 0);
  const todayWeekIdx = weekDates.indexOf(today);

  const heatmapDays: HeatmapDay[] = useMemo(() => {
    return (heatmapActivity.data ?? []).map((d) => {
      const steps = d.steps ?? 0;
      const mins = d.workoutMinutes;
      let level: 0 | 1 | 2 | 3 = 0;
      if (d.workouts >= 2 || mins > 45 || steps >= 10000) level = 3;
      else if (d.workouts >= 1 || mins >= 20 || steps >= 7500) level = 2;
      else if (mins > 0 || steps >= 3000) level = 1;

      const parts: string[] = [];
      if (d.workouts > 0) parts.push(`${d.workouts} workout${d.workouts === 1 ? '' : 's'}${mins > 0 ? ` (${mins} min)` : ''}`);
      if (steps > 0) parts.push(`${steps.toLocaleString('en-US')} steps`);
      const summary = `${shortDate(d.localDate)} · ${parts.length > 0 ? parts.join(' · ') : 'No activity logged'}`;
      return { localDate: d.localDate, level, summary };
    });
  }, [heatmapActivity.data]);

  return (
    <ScreenContainer scrollEnabled={scrollEnabled}>
      <ScreenHeader
        title="Activity"
        right={<IconButton icon="book-open-variant" label="Exercise library" onPress={() => router.push('/exercise')} />}
      />

      {weekly.isError || days.isError || onDate.isError || recent.isError ? (
        <ErrorState title="Couldn't load your workouts" message="Your data is safe on this device. Try again." />
      ) : !weekly.data || !recent.data ? (
        <LoadingState />
      ) : (
        <>
          <TrackCard />

          <HealthTodayCard date={today} />

          <View>
            <SectionHeader title="This week" />
            <View style={styles.section}>
              <View style={styles.metrics}>
                <MetricCard label="Workouts" value={String(thisWeek?.workouts ?? 0)} icon="calendar-check" color="activity" />
                <MetricCard label="Time" value={formatDuration(thisWeek?.minutes ?? 0)} icon="timer-outline" color="activity" />
                <MetricCard
                  label="Burned (est.)"
                  value={(thisWeek?.kcal ?? 0).toLocaleString('en-US')}
                  unit="kcal"
                  icon="fire"
                  color="calories"
                />
              </View>
              {chart.some((c) => c.value > 0) ? (
                <Surface style={styles.chartBlock}>
                  <AppText variant="label">Workout minutes · {WEEKS} weeks</AppText>
                  <BarChart
                    data={chart}
                    unit="min"
                    highlight={chart.length - 1}
                    accessibilityLabel={`Workout minutes for the last ${WEEKS} weeks: ${chart.map((c) => c.value).join(', ')}`}
                  />
                  <AppText variant="caption" color="textTertiary">
                    Workouts without a duration aren’t counted here. Burned calories are MET-based estimates and are not added to
                    your food budget.
                  </AppText>
                </Surface>
              ) : null}
              <View style={styles.actions}>
                <View style={styles.flex}>
                  <Button label="Strength" icon="dumbbell" onPress={() => log('strength')} fullWidth />
                </View>
                <View style={styles.flex}>
                  <Button label="Cardio" icon="run" variant="secondary" onPress={() => log('cardio')} fullWidth />
                </View>
              </View>
            </View>
          </View>

          {hasSteps ? (
            <View>
              <SectionHeader title="Weekly steps" />
              <Surface>
                <BarChart
                  data={stepsData}
                  color="activity"
                  unit="steps"
                  target={stepsGoal > 0 ? stepsGoal : null}
                  highlight={todayWeekIdx >= 0 ? todayWeekIdx : undefined}
                  accessibilityLabel={`Steps this week: ${stepsData.map((s) => `${s.label} ${s.value}`).join(', ')}`}
                />
              </Surface>
            </View>
          ) : null}

          {heatmapDays.length > 0 ? (
            <View>
              <SectionHeader title="Consistency" />
              <Surface>
                <ActivityHeatmap
                  days={heatmapDays}
                  startsOn={startsOn}
                  today={today}
                  accessibilityLabel={`Activity consistency over the last ${HEATMAP_WEEKS} weeks`}
                />
              </Surface>
            </View>
          ) : null}

          <View>
            <SectionHeader title="History" />
            <Surface padded={false} style={styles.calendar}>
              <ActivityCalendar
                selected={selected}
                today={today}
                marked={marked}
                startsOn={startsOn}
                onSelect={setSelected}
                onMonthChange={setMonth}
                onTouchingChange={(t) => setScrollEnabled(!t)}
              />
            </Surface>
          </View>

          <View style={styles.section}>
            <AppText variant="h2" accessibilityRole="header">
              {dateLabel(selected, today)}
            </AppText>
            {onDate.data && onDate.data.length > 0 ? (
              <WorkoutList workouts={onDate.data} onOpen={open} />
            ) : (
              <AppText variant="bodySecondary" color="textTertiary">
                No workouts on this day.
              </AppText>
            )}
          </View>

          {recent.data.length > 0 ? (
            <View>
              <SectionHeader title="Recent" />
              <WorkoutList workouts={recent.data} onOpen={open} withDate />
            </View>
          ) : (
            <EmptyState
              icon="dumbbell"
              title="No workouts yet"
              message="Log a strength session or some cardio to start your history and personal records."
            />
          )}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: Space.md },
  metrics: { flexDirection: 'row', gap: Space.lg },
  calendar: { overflow: 'hidden', paddingVertical: Space.sm },
  section: { gap: Space.lg },
  chartBlock: { gap: Space.md },
});
