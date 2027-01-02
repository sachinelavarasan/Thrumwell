import type { HeightUnit, MeasurementSite, WeightUnit } from '@thrumwell/db';
import type { BmiCategory } from '@thrumwell/nutrition-core';
import { lengthFromCm, weightFromKg } from '@thrumwell/nutrition-core';

import { shiftDate } from '@/features/food/format';

export const BMI_LABELS: Record<BmiCategory, string> = {
  underweight: 'Underweight',
  normal: 'Healthy range',
  overweight: 'Overweight',
  obese: 'Obese',
};

export const MEASUREMENT_LABELS: Record<MeasurementSite, string> = {
  waistCm: 'Waist',
  hipCm: 'Hip',
  chestCm: 'Chest',
  armCm: 'Arm',
  thighCm: 'Thigh',
};

export const formatBodyWeight = (kg: number, unit: WeightUnit) => `${weightFromKg(kg, unit)} ${unit}`;

export const formatLength = (cm: number, unit: HeightUnit) => `${lengthFromCm(cm, unit)} ${unit}`;

/** Fewest logged days per week before a week-over-week comparison is shown. */
export const MIN_DAYS_TO_COMPARE = 3;

/**
 * "120 kcal/day more than last week" — or null when either week has too few
 * logged days for the averages to mean anything.
 */
export function compareWeeks(
  current: { daysLogged: number; average: { calories: number } | null },
  previous: { daysLogged: number; average: { calories: number } | null },
): string | null {
  if (!current.average || !previous.average) return null;
  if (current.daysLogged < MIN_DAYS_TO_COMPARE || previous.daysLogged < MIN_DAYS_TO_COMPARE) return null;
  const delta = current.average.calories - previous.average.calories;
  if (Math.abs(delta) < 10) return 'About the same as last week';
  return `${Math.abs(delta).toLocaleString('en-US')} kcal/day ${delta > 0 ? 'more' : 'less'} than last week`;
}

/** Signed change with a real minus sign: "−0.6 kg", "+0.4 kg", "No change". */
export function formatChange(deltaKg: number, unit: WeightUnit): string {
  const v = weightFromKg(Math.abs(deltaKg), unit);
  if (v === 0) return 'No change';
  return `${deltaKg < 0 ? '−' : '+'}${v} ${unit}`;
}

export function formatLengthChange(deltaCm: number, unit: HeightUnit): string {
  const v = lengthFromCm(Math.abs(deltaCm), unit);
  if (v === 0) return 'No change';
  return `${deltaCm < 0 ? '−' : '+'}${v} ${unit}`;
}

const parse = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y!, m! - 1, day!);
};

/** "7–13 Dec 2026" or "28 Dec 2026 – 3 Jan 2027". */
export const weekLabel = (start: string) => periodLabel(start, shiftDate(start, 6));

/** The same for any two dates; one day reads "7 Dec 2026". */
export function periodLabel(from: string, to: string): string {
  const a = parse(from);
  const b = parse(to);
  const day = (d: Date) => d.getDate();
  const mon = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short' });
  if (a.getFullYear() !== b.getFullYear()) {
    return `${day(a)} ${mon(a)} ${a.getFullYear()} – ${day(b)} ${mon(b)} ${b.getFullYear()}`;
  }
  if (a.getMonth() !== b.getMonth()) return `${day(a)} ${mon(a)} – ${day(b)} ${mon(b)} ${b.getFullYear()}`;
  if (from === to) return `${day(a)} ${mon(a)} ${a.getFullYear()}`;
  return `${day(a)}–${day(b)} ${mon(b)} ${b.getFullYear()}`;
}

/** Short weekday for a date: "Mon". */
export const weekday = (d: string) => parse(d).toLocaleDateString('en-US', { weekday: 'short' });

/** "12 Dec" */
export const shortDate = (d: string) => parse(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export type HistoryRange = '1m' | '3m' | '6m' | '1y' | 'all';
export const HISTORY_RANGES: readonly { value: HistoryRange; label: string }[] = [
  { value: '1m', label: '1M' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
];

/** First date of a history range ending today ('' = all time). */
export function rangeStart(range: HistoryRange, today: string): string {
  const days = { '1m': 30, '3m': 91, '6m': 182, '1y': 365, all: 0 }[range];
  return days ? shiftDate(today, -days + 1) : '';
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;
