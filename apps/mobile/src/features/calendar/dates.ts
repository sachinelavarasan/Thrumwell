import { shiftDate } from '@/features/food/format';

const noon = (d: string) => Date.parse(`${d}T12:00:00`);

/** Seven days ending today, or the earlier seven-day stretch that holds `selected`. Oldest first, never a future day. */
export function stripDates(selected: string, today: string): string[] {
  const daysAgo = Math.max(0, Math.round((noon(today) - noon(selected)) / 86_400_000));
  const end = shiftDate(today, -7 * Math.floor(daysAgo / 7));
  return Array.from({ length: 7 }, (_, i) => shiftDate(end, i - 6));
}

/** A week either way for the strip's swipe; stops at today. */
export function shiftWeek(selected: string, weeks: 1 | -1, today: string): string {
  const next = shiftDate(selected, 7 * weeks);
  return next > today ? today : next;
}

/** "Today, 30 December", "Yesterday, 29 December", "Monday 28 December", with the year when it isn't this one. */
export function longDateLabel(localDate: string, today: string): string {
  const date = new Date(noon(localDate));
  const year = localDate.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' as const };
  if (localDate !== today && localDate !== shiftDate(today, -1)) {
    return date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...year }).replace(',', '');
  }
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...year });
  return `${localDate === today ? 'Today' : 'Yesterday'}, ${day}`;
}
