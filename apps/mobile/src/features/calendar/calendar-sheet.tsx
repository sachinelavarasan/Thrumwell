import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, BottomSheet, Button, IconButton } from '@/components/ui';
import { todayLocal } from '@/features/food/format';
import { useDiaryWeek } from '@/features/food/queries';
import { monthLabel, monthOf, monthRange, shiftMonth } from '@/features/workouts/format';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, TouchTarget } from '@/theme/tokens';

import { MonthGrid } from './month-grid';

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const monthName = (mm: string) => new Date(2026, Number(mm) - 1, 1).toLocaleDateString('en-US', { month: 'short' });

export type DateUnit = 'day' | 'week' | 'month';

export interface CalendarSheetProps {
  visible: boolean;
  /** 'YYYY-MM-DD', or 'YYYY-MM' when picking a month. */
  value: string;
  unit?: DateUnit;
  /** Dots under days with food logged. */
  showLogged?: boolean;
  onPick: (value: string) => void;
  onClose: () => void;
}

const TITLES: Record<DateUnit, string> = { day: 'Choose a day', week: 'Choose a week', month: 'Choose a month' };

/** Jump straight to any past day, week or month. The future can't be picked. */
export function CalendarSheet({ visible, value, unit = 'day', showLogged, onPick, onClose }: CalendarSheetProps) {
  const pick = (v: string) => {
    onPick(v);
    onClose();
  };
  // The sheet drops its content when closed, so each opening starts at the current value.
  return (
    <BottomSheet visible={visible} title={TITLES[unit]} onClose={onClose}>
      {unit === 'month' ? (
        <Months value={value} onPick={pick} />
      ) : (
        <Days value={value} wholeWeek={unit === 'week'} showLogged={!!showLogged} onPick={pick} />
      )}
    </BottomSheet>
  );
}

function Pager({
  label,
  what,
  onPrevious,
  onNext,
  canGoNext,
}: {
  label: string;
  what: 'month' | 'year';
  onPrevious: () => void;
  onNext: () => void;
  canGoNext: boolean;
}) {
  return (
    <View style={styles.pager}>
      <IconButton icon="chevron-left" label={`Previous ${what}`} onPress={onPrevious} filled />
      <AppText variant="h3" align="center" style={styles.flex} accessibilityLiveRegion="polite">
        {label}
      </AppText>
      {canGoNext ? (
        <IconButton icon="chevron-right" label={`Next ${what}`} onPress={onNext} filled />
      ) : (
        <View style={styles.spacer} />
      )}
    </View>
  );
}

function Days({
  value,
  wholeWeek,
  showLogged,
  onPick,
}: {
  value: string;
  wholeWeek: boolean;
  showLogged: boolean;
  onPick: (v: string) => void;
}) {
  const { colors } = useTheme();
  const today = todayLocal();
  const [month, setMonth] = useState(monthOf(value));
  const { from, to } = monthRange(month);
  const days = useDiaryWeek(from, to).data;
  const logged = new Set(showLogged ? (days ?? []).filter((d) => d.calories > 0).map((d) => d.localDate) : []);
  const thisPeriod = wholeWeek ? 'This week' : 'Today';

  return (
    <>
      <Pager
        label={monthLabel(month)}
        what="month"
        onPrevious={() => setMonth(shiftMonth(month, -1))}
        onNext={() => setMonth(shiftMonth(month, 1))}
        canGoNext={month < monthOf(today)}
      />
      <View style={styles.weeks}>
        <MonthGrid
          month={month}
          value={value}
          wholeWeek={wholeWeek}
          marks={showLogged ? { days: logged, color: 'calories', label: 'food logged' } : undefined}
          onPick={onPick}
        />
      </View>
      {showLogged ? (
        <View style={styles.legend}>
          <View style={[styles.legendDot, { backgroundColor: colors.calories }]} />
          <AppText variant="caption">Food logged</AppText>
        </View>
      ) : null}
      <Button label={thisPeriod} variant="secondary" onPress={() => onPick(today)} fullWidth />
    </>
  );
}

function Months({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  const { colors } = useTheme();
  const current = monthOf(todayLocal());
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  return (
    <>
      <Pager
        label={String(year)}
        what="year"
        onPrevious={() => setYear(year - 1)}
        onNext={() => setYear(year + 1)}
        canGoNext={year < Number(current.slice(0, 4))}
      />
      <View style={styles.months}>
        {MONTHS.map((mm) => {
          const ym = `${year}-${mm}`;
          const on = ym === value;
          const future = ym > current;
          return (
            <Pressable
              key={mm}
              accessibilityRole="button"
              accessibilityLabel={monthLabel(ym)}
              accessibilityState={{ selected: on, disabled: future }}
              disabled={future}
              onPress={() => onPick(ym)}
              style={({ pressed }) => [
                styles.month,
                { backgroundColor: on ? colors.accent : colors.surfaceMuted, opacity: future ? 0.4 : pressed ? 0.6 : 1 },
              ]}>
              <AppText variant="bodyStrong" color={on ? 'onAccent' : ym === current ? 'accent' : 'text'}>
                {monthName(mm)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pager: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  spacer: { width: TouchTarget },
  // Always room for six weeks, so the arrows stay put from month to month.
  weeks: { minHeight: TouchTarget * 6 + 24 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Space.sm },
  legendDot: { width: 6, height: 6, borderRadius: 3 },
  months: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  month: { width: '31%', flexGrow: 1, minHeight: TouchTarget + 4, borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
});
