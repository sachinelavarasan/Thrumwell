import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { useDiaryWeek } from '@/features/food/queries';
import { goalForDate } from '@/features/goals/day-targets';
import { useGoal } from '@/features/profile/queries';
import { useSettings } from '@/features/settings/use-settings';
import { Space, TouchTarget } from '@/theme/tokens';

import { DateButton } from './date-button';
import { longDateLabel, stripDates } from './dates';
import { WeekStrip } from './week-strip';

/** The day control shared by Today and Food: the date (opens the calendar), a way back to today, and the week. */
export function DayPicker({
  date,
  today,
  onChange,
  trailing,
}: {
  date: string;
  today: string;
  onChange: (localDate: string) => void;
  /** Shown beside the date while today is open; gives way to the "Today" button on other days. */
  trailing?: ReactNode;
}) {
  const dates = stripDates(date, today);
  const eaten = useDiaryWeek(dates[0]!, dates[6]!).data;
  const goal = useGoal().data;
  const settings = useSettings().data;
  // Built from the dates, not the query, so the strip never waits for or flashes an older week.
  const days = dates.map((localDate) => ({
    localDate,
    calories: eaten?.find((d) => d.localDate === localDate)?.calories ?? 0,
    target: goal ? goalForDate(goal, settings, localDate).goal.calorieTarget : 0,
  }));
  return (
    <View style={styles.picker}>
      <View style={styles.head}>
        <DateButton label={longDateLabel(date, today)} value={date} showLogged onPick={onChange} />
        {date === today ? <View>{trailing}</View> : <Button label="Today" variant="ghost" onPress={() => onChange(today)} />}
      </View>
      <WeekStrip days={days} selected={date} today={today} onSelect={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: Space.sm },
  // Wraps with large text, so the date is never cut short.
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm, minHeight: TouchTarget },
});
