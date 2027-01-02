import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { weekLabel } from '@/features/progress/format';
import { monthLabel, monthOf, shiftMonth } from '@/features/workouts/format';
import { Space, TouchTarget } from '@/theme/tokens';

import type { DateUnit } from './calendar-sheet';
import { DateButton } from './date-button';

const label = (value: string, unit: DateUnit) =>
  unit === 'month' ? monthLabel(value) : unit === 'week' ? weekLabel(value) : dateLabel(value);
const step = (value: string, unit: DateUnit, by: 1 | -1) =>
  unit === 'month' ? shiftMonth(value, by) : shiftDate(value, by * (unit === 'week' ? 7 : 1));

/**
 * Steps through days, weeks or months; tapping the date opens the calendar.
 * `value` is the day, the week's first day, or 'YYYY-MM'. For weeks, `onChange`
 * may get any day of the week picked.
 */
export function DateSelector({
  value,
  onChange,
  unit = 'day',
  showLogged,
}: {
  value: string;
  onChange: (value: string) => void;
  unit?: DateUnit;
  showLogged?: boolean;
}) {
  const today = todayLocal();
  const next = step(value, unit, 1);
  const canGoNext = next <= (unit === 'month' ? monthOf(today) : today);
  return (
    <View style={styles.row}>
      <IconButton icon="chevron-left" filled label={`Previous ${unit}`} onPress={() => onChange(step(value, unit, -1))} />
      <View style={styles.middle}>
        <DateButton label={label(value, unit)} value={value} unit={unit} showLogged={showLogged} onPick={onChange} />
      </View>
      {canGoNext ? (
        <IconButton icon="chevron-right" filled label={`Next ${unit}`} onPress={() => onChange(next)} />
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  middle: { flex: 1, alignItems: 'center' },
  spacer: { width: TouchTarget },
});
