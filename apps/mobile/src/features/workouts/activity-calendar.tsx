import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { CalendarProvider, ExpandableCalendar, type DateData } from 'react-native-calendars';

import { Icon } from '@/components/ui';
import { useTheme } from '@/theme/theme-provider';
import { FontFamily } from '@/theme/tokens';

const NAV = ExpandableCalendar.navigationTypes;
/** Only an explicit day tap changes the selection; scrolling weeks or months doesn't. */
const NO_AUTO_SELECT = [NAV.MONTH_SCROLL, NAV.WEEK_SCROLL, NAV.MONTH_ARROWS, NAV.WEEK_ARROWS];

/**
 * Workout history calendar (react-native-calendars `ExpandableCalendar`).
 * Closed it is a one-week strip; drag down (or tap the handle) to open the
 * full month, drag up to close. Days with workouts get a dot, future days are
 * disabled. With a screen reader on, the library renders a plain month grid.
 *
 * It lives inside the page's ScrollView, so `onTouchingChange` lets the screen
 * pause its own scrolling while a finger is on the calendar — otherwise the
 * page would steal the vertical drag.
 */
export function ActivityCalendar({
  selected,
  today,
  marked,
  startsOn,
  onSelect,
  onMonthChange,
  onTouchingChange,
}: {
  selected: string;
  today: string;
  marked: ReadonlySet<string>;
  startsOn: 0 | 1;
  onSelect: (date: string) => void;
  onMonthChange: (month: string) => void;
  onTouchingChange?: (touching: boolean) => void;
}) {
  const { colors } = useTheme();

  const theme = useMemo(
    () => ({
      calendarBackground: colors.surface,
      backgroundColor: colors.surface,
      dayTextColor: colors.text,
      textDisabledColor: colors.textTertiary,
      monthTextColor: colors.text,
      textSectionTitleColor: colors.textTertiary,
      todayTextColor: colors.accent,
      selectedDayBackgroundColor: colors.accent,
      selectedDayTextColor: colors.onAccent,
      dotColor: colors.activity,
      selectedDotColor: colors.onAccent,
      arrowColor: colors.textSecondary,
      disabledArrowColor: colors.surfaceMuted,
      expandableKnobColor: colors.textTertiary,
      textDayFontFamily: FontFamily.medium,
      textMonthFontFamily: FontFamily.semiBold,
      textDayHeaderFontFamily: FontFamily.semiBold,
      textDayFontSize: 15,
      textMonthFontSize: 17,
      textDayHeaderFontSize: 11,
      weekVerticalMargin: 4,
    }),
    [colors],
  );

  // The library speaks "[today] <weekday day month year>" then the marking's
  // accessibilityLabel, so the label only adds what the dot and fill show.
  const markedDates = useMemo(() => {
    const out: Record<string, { marked?: boolean; selected?: boolean; dotColor?: string; accessibilityLabel?: string }> = {};
    for (const d of marked) out[d] = { marked: true, dotColor: colors.activity, accessibilityLabel: 'has workouts' };
    const has = marked.has(selected);
    out[selected] = { ...out[selected], selected: true, accessibilityLabel: has ? 'selected, has workouts' : 'selected' };
    return out;
  }, [marked, selected, colors.activity]);

  const touching = (value: boolean) => () => onTouchingChange?.(value);
  // Month/week pages must match the panel width, not the screen width.
  const [width, setWidth] = useState(0);

  return (
    <View
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      onTouchStart={touching(true)}
      onTouchEnd={touching(false)}
      onTouchCancel={touching(false)}>
      {width > 0 && (
        <CalendarProvider
          date={selected}
          onDateChanged={(date) => onSelect(date)}
          onMonthChange={(d: DateData) => onMonthChange(d.dateString.slice(0, 7))}
          disableAutoDaySelection={NO_AUTO_SELECT}
          theme={theme}>
          <ExpandableCalendar
            key={`${startsOn}-${width}`}
            calendarWidth={width}
            firstDay={startsOn}
            maxDate={today}
            markedDates={markedDates}
            allowShadow={false}
            hideExtraDays
            monthFormat="MMMM yyyy"
            renderArrow={(direction) => (
              <Icon name={direction === 'left' ? 'chevron-left' : 'chevron-right'} size={22} color="textSecondary" />
            )}
            theme={theme}
          />
        </CalendarProvider>
      )}
    </View>
  );
}
