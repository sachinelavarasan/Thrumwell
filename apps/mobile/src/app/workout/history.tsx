import { weekStartOf } from '@thrumwell/db';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ActivityHeatmap, BarChart, type HeatmapDay } from '@/components/charts/charts';
import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, LoadingState, SectionHeader, Surface } from '@/components/ui';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { shortDate } from '@/features/progress/format';
import { useSettings } from '@/features/settings/use-settings';
import { useActivityRange } from '@/features/today/queries';
import { ActivityCalendar } from '@/features/workouts/activity-calendar';
import { WorkoutList } from '@/features/workouts/components';
import { monthOf, monthRange } from '@/features/workouts/format';
import { useRecentWorkouts, useWeeklyTotals, useWorkoutDays, useWorkoutsOnDate } from '@/features/workouts/queries';
import { Space } from '@/theme/tokens';

const WEEKS = 8;
const HEATMAP_WEEKS = 10;
const RECENT = 20;

/** Every workout by day, plus the longer view: weekly minutes and consistency. */
export default function WorkoutHistoryScreen() {
  const today = todayLocal();
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const range = monthRange(month);

  const settings = useSettings().data;
  const startsOn = settings?.weekStartsOn ?? 1;
  const weekly = useWeeklyTotals(WEEKS, today, startsOn);
  const days = useWorkoutDays(range.from, range.to);
  const onDate = useWorkoutsOnDate(selected);
  const recent = useRecentWorkouts(RECENT);

  const heatmapDates = useMemo(() => {
    const currentWeekStart = weekStartOf(today, startsOn);
    const first = shiftDate(currentWeekStart, -(HEATMAP_WEEKS - 1) * 7);
    return Array.from({ length: HEATMAP_WEEKS * 7 }, (_, i) => shiftDate(first, i));
  }, [today, startsOn]);
  const heatmapActivity = useActivityRange(heatmapDates);

  const marked = useMemo(() => new Set((days.data ?? []).map((d) => d.localDate)), [days.data]);
  const open = (id: string) => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: id } });
  const log = (kind: 'strength' | 'cardio') => router.push({ pathname: `/workout/${kind}`, params: { date: selected } });

  const chart = (weekly.data ?? []).map((w) => ({
    label: `${Number(w.weekStart.slice(8))}/${Number(w.weekStart.slice(5, 7))}`,
    detailLabel: `Week of ${shortDate(w.weekStart)}`,
    value: w.minutes,
  }));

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
      <StackHeader title="Workout history" />
      {weekly.isError || days.isError || onDate.isError || recent.isError ? (
        <ErrorState title="Couldn't load your workouts" message="Your data is safe on this device. Try again." />
      ) : !weekly.data || !recent.data ? (
        <LoadingState />
      ) : (
        <>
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
            <View style={styles.actions}>
              <View style={styles.flex}>
                <Button label="Log strength" icon="dumbbell" variant="secondary" onPress={() => log('strength')} fullWidth />
              </View>
              <View style={styles.flex}>
                <Button label="Log cardio" icon="run" variant="secondary" onPress={() => log('cardio')} fullWidth />
              </View>
            </View>
          </View>

          {recent.data.length > 0 ? (
            <View>
              <SectionHeader title="Recent" />
              <WorkoutList workouts={recent.data} onOpen={open} withDate />
            </View>
          ) : null}

          {chart.some((c) => c.value > 0) ? (
            <Surface style={styles.chartBlock}>
              <AppText variant="label">Workout minutes · {WEEKS} weeks</AppText>
              <BarChart
                data={chart}
                unit="min"
                highlight={chart.length - 1}
                accessibilityLabel={`Workout minutes for the last ${WEEKS} weeks: ${chart.map((c) => c.value).join(', ')}`}
              />
              <AppText variant="caption">Workouts without a duration aren’t counted here.</AppText>
            </Surface>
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
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: Space.md },
  calendar: { overflow: 'hidden', paddingVertical: Space.sm },
  section: { gap: Space.lg },
  chartBlock: { gap: Space.md },
});
