import { weekStartOf, type WeightUnit } from '@thrumwell/db';
import { reviewWeek, summarizePeriod, type WeekFact, type WeekFocus, type WeekReview } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Icon, ListRow, Reveal, SectionHeader, Surface, type IconName } from '@/components/ui';
import { shiftDate, todayLocal } from '@/features/food/format';
import { useDayGoals } from '@/features/goals/day-targets';
import { useSettings } from '@/features/settings/use-settings';
import { formatDuration } from '@/features/workouts/format';
import { Space, type ColorToken } from '@/theme/tokens';

import { targetsOf } from './components';
import { formatChange } from './format';
import { useRecordsBetween, useReportDays, useWeighIns } from './queries';

/** The review of the finished week starting on `start`: undefined while loading, null with nothing to review. */
export function useWeekReview(start: string): WeekReview | null | undefined {
  const today = todayLocal();
  const end = shiftDate(start, 6);
  const from = shiftDate(start, -7);
  const days = useReportDays(start, end).data;
  const before = useReportDays(from, shiftDate(start, -1)).data;
  const weighIns = useWeighIns('', end).data;
  const records = useRecordsBetween(start, end).data;
  const goals = useDayGoals();
  if (!days || !before || !weighIns || !records || goals === undefined) return undefined;
  if (end >= today) return null;
  const targetsFor = (d: string) => targetsOf(goals?.(d)?.goal);
  return reviewWeek({
    summary: summarizePeriod({ from: start, to: end, today, days, targetsFor, weighIns }),
    previous: summarizePeriod({ from, to: shiftDate(start, -1), today, days: before, targetsFor }),
    days,
    targetsFor,
    plannedWorkoutDays: days.filter((d) => goals?.(d.localDate)?.kind === 'workout').length,
    recordExercises: records.map((r) => r.exerciseName),
  });
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function factText(f: WeekFact, unit: WeightUnit): string {
  switch (f.kind) {
    case 'records':
      return f.exercises.length === 1
        ? `New personal record in ${f.exercises[0]}`
        : `New personal records in ${f.exercises.length} exercises`;
    case 'workouts': {
      const time = f.minutes > 0 ? `, ${formatDuration(f.minutes)} in total` : '';
      const more = f.before != null && f.count > f.before ? `, ${f.count - f.before} more than the week before` : '';
      return `${plural(f.count, 'workout')}${time}${more}`;
    }
    case 'target':
      return `Calories on target on ${f.days} of ${f.of} days`;
    case 'protein':
      return `Protein at or near target on ${f.days} of ${f.of} days`;
    case 'logged':
      return `Food logged on ${f.days} of ${f.of} days`;
    case 'weight': {
      const change = formatChange(f.changeKg, unit);
      return change === 'No change' ? 'Weight trend stayed the same' : `Weight trend ${change}`;
    }
  }
}

export function focusText(f: WeekFocus): { title: string; why: string } {
  switch (f.kind) {
    case 'log':
      return {
        title: `Log food on ${f.days} days`,
        why: `Last week it was ${f.done}. More logged days make your averages reliable.`,
      };
    case 'train':
      return { title: `Train on ${plural(f.days, 'day')}`, why: `Last week it was ${f.done} of the ${f.planned} you planned.` };
    case 'protein':
      return {
        title: `Reach your protein target on ${plural(f.days, 'day')}`,
        why: `Last week it was ${f.done} of ${f.of}. The other days were about ${f.shortG} g short.`,
      };
    case 'target':
      return { title: `Land near your calorie target on ${plural(f.days, 'day')}`, why: `Last week it was ${f.done} of ${f.of}.` };
    case 'fiber':
      return { title: 'Get a little more fiber', why: `Last week you averaged ${f.averageG} g a day. Your target is ${f.targetG} g.` };
    case 'keep':
      return { title: 'Keep it going', why: `You logged food on ${f.done} days last week.` };
  }
}

const FACT_ICON: Record<WeekFact['kind'], { icon: IconName; color: ColorToken }> = {
  records: { icon: 'trophy-outline', color: 'gold' },
  workouts: { icon: 'dumbbell', color: 'activity' },
  target: { icon: 'target', color: 'positive' },
  protein: { icon: 'food-drumstick-outline', color: 'protein' },
  logged: { icon: 'calendar-check', color: 'accent' },
  weight: { icon: 'scale-bathroom', color: 'textSecondary' },
};

/** What happened in the week, and for the latest one, what to aim for now. */
export function WeekReviewCard({ review, unit, showFocus }: { review: WeekReview; unit: WeightUnit; showFocus: boolean }) {
  const focus = focusText(review.focus);
  if (review.facts.length === 0 && !showFocus) return null;
  return (
    <Surface style={styles.card}>
      {review.facts.map((f) => (
        <View key={f.kind} style={styles.row}>
          <Icon name={FACT_ICON[f.kind].icon} size={20} color={FACT_ICON[f.kind].color} />
          <AppText variant="body" style={styles.flex}>
            {factText(f, unit)}
          </AppText>
        </View>
      ))}
      {showFocus ? (
        <View style={styles.focus}>
          <AppText variant="bodySecondary">Focus for the current week</AppText>
          <AppText variant="h3">{focus.title}</AppText>
          <AppText variant="bodySecondary">{focus.why}</AppText>
        </View>
      ) : null}
    </Surface>
  );
}

/** Last week on the Progress tab. */
export function LastWeekReview({ weekStart, unit }: { weekStart: string; unit: WeightUnit }) {
  const start = shiftDate(weekStart, -7);
  const review = useWeekReview(start);
  if (!review) return null;
  return (
    <Reveal index={2}>
      <SectionHeader
        title="Last week"
        actionLabel="See report"
        onAction={() => router.push({ pathname: '/reports/week', params: { start } })}
      />
      <WeekReviewCard review={review} unit={unit} showFocus />
    </Reveal>
  );
}

/** Days into a new week that Today points to the review. */
const REMIND_DAYS = 2;

/** On Today at the start of a week: last week is ready to look back on. */
export function WeekReviewPrompt({ today }: { today: string }) {
  const settings = useSettings().data;
  const weekStart = weekStartOf(today, settings?.weekStartsOn ?? 1);
  const start = shiftDate(weekStart, -7);
  const review = useWeekReview(start);
  if (!settings || !review || today >= shiftDate(weekStart, REMIND_DAYS)) return null;
  return (
    <Surface padded={false}>
      <ListRow
        icon="calendar-week"
        iconColor="accent"
        title="Your week in review"
        subtitle={`This week: ${focusText(review.focus).title.replace(/^./, (c) => c.toLowerCase())}`}
        onPress={() => router.push({ pathname: '/reports/week', params: { start } })}
        last
      />
    </Surface>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  focus: { gap: Space.xs, paddingTop: Space.sm },
});
