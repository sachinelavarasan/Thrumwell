import { shiftDate } from '@/features/food/format';

const noon = (d: string) => Date.parse(`${d}T12:00:00`);

/** Seven days ending today, or the earlier seven-day stretch that holds `selected`. Oldest first, never a future day. */
export function stripDates(selected: string, today: string): string[] {
  const daysAgo = Math.max(0, Math.round((noon(today) - noon(selected)) / 86_400_000));
  const end = shiftDate(today, -7 * Math.floor(daysAgo / 7));
  return Array.from({ length: 7 }, (_, i) => shiftDate(end, i - 6));
}
