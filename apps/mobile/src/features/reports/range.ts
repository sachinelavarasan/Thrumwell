import { shiftDate } from '@/features/food/format';

/** A year, leap day included: more would only make an unreadable report. */
export const MAX_RANGE_DAYS = 366;

export interface DateRange {
  from: string;
  to: string;
}

export const RANGE_PRESETS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]['value'];

export const presetRange = (preset: RangePreset, today: string): DateRange => ({ from: shiftDate(today, 1 - Number(preset)), to: today });

/** The preset these dates are, if any. */
export const presetOf = (r: DateRange, today: string): RangePreset | null =>
  RANGE_PRESETS.find((p) => r.to === today && presetRange(p.value, today).from === r.from)?.value ?? null;

/** Changes one end. The date just picked always stands: the other end moves if they cross or are over a year apart. */
export function withEnd(r: DateRange, end: keyof DateRange, date: string): DateRange {
  if (end === 'from') {
    const last = shiftDate(date, MAX_RANGE_DAYS - 1);
    return { from: date, to: r.to < date ? date : r.to > last ? last : r.to };
  }
  const first = shiftDate(date, 1 - MAX_RANGE_DAYS);
  return { from: r.from > date ? date : r.from < first ? first : r.from, to: date };
}
