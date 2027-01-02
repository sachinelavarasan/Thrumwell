import { toLocalDate, type FoodRecord, type MealType, type Verification } from '@thrumwell/db';
import { GRAMS_PER_OUNCE, type FoodWeightUnit } from '@thrumwell/nutrition-core';

/** Pure date / label helpers for the food diary. Dates are local 'YYYY-MM-DD'. */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const todayLocal = (now: number = Date.now()) => toLocalDate(now);

function parseLocal(localDate: string): [number, number, number] {
  const [y, m, d] = localDate.split('-').map(Number);
  return [y!, m! - 1, d!];
}

/** Calendar shift that is safe across DST changes (works on y/m/d, not ms). */
export function shiftDate(localDate: string, days: number): string {
  const [y, m, d] = parseLocal(localDate);
  return toLocalDate(new Date(y, m, d + days));
}

export function dateLabel(localDate: string, today: string = todayLocal()): string {
  if (localDate === today) return 'Today';
  if (localDate === shiftDate(today, -1)) return 'Yesterday';
  if (localDate === shiftDate(today, 1)) return 'Tomorrow';
  const [y, m, d] = parseLocal(localDate);
  const date = new Date(y, m, d);
  const base = `${WEEKDAYS[date.getDay()]}, ${d} ${MONTHS[m]}`;
  return y === Number(today.slice(0, 4)) ? base : `${base} ${y}`;
}

/** Now for today's entries; midday for back-filled days (keeps them inside that day). */
export function eatenAtFor(localDate: string, now: number = Date.now()): number {
  if (localDate === toLocalDate(now)) return now;
  const [y, m, d] = parseLocal(localDate);
  return new Date(y, m, d, 12).getTime();
}

export function defaultMealFor(hour: number): MealType {
  if (hour < 11) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 18) return 'snack';
  return 'dinner';
}

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

export const MEAL_OPTIONS = (['breakfast', 'lunch', 'dinner', 'snack'] as const).map((value) => ({
  value,
  label: MEAL_LABELS[value],
}));

export const isMealType = (v: unknown): v is MealType => v === 'breakfast' || v === 'lunch' || v === 'dinner' || v === 'snack';

export const VERIFICATION_LABELS: Record<Verification, string> = {
  verified: 'Verified',
  estimated: 'Estimated',
  user: 'User-entered',
};

const NO_PLURAL = new Set(['g', 'oz', 'ml', 'tsp', 'tbsp']);

/** "150 g", "1 bowl", "2 bowls", "0.5 cup". */
export function formatQuantity(quantity: number, unit: string): string {
  const q = Math.round(quantity * 100) / 100;
  const plural = q !== 1 && !NO_PLURAL.has(unit) && !unit.endsWith('s');
  return `${q} ${plural ? `${unit}s` : unit}`;
}

/** Stored grams in the user's food unit: "113.4 g" or "4 oz". */
export const formatGrams = (g: number, unit: FoodWeightUnit = 'g') =>
  unit === 'oz' ? `${Math.round((g / GRAMS_PER_OUNCE) * 10) / 10} oz` : `${Math.round(g * 10) / 10} g`;

/** A food's usual serving and its calories; foods measured in grams use 100 g. */
export function servingOf(food: FoodRecord, weight: FoodWeightUnit): { label: string; kcal: number } {
  if (food.servingUnit === 'g') return { label: 'per 100 g', kcal: Math.round(food.kcalPer100g) };
  return {
    label: `1 ${food.servingUnit} (${formatGrams(food.servingGrams, weight)})`,
    kcal: Math.round((food.kcalPer100g * food.servingGrams) / 100),
  };
}

/** The diary on a day: where every "logged" action ends, whichever section of Food was open before. */
export const diaryOn = (date: string) => ({ pathname: '/food', params: { date, tab: 'diary' } }) as const;

export const formatKcal = (kcal: number) => `${Math.round(kcal).toLocaleString('en-US')} kcal`;

/** Parse a positive decimal typed by the user ("1,5" is accepted). Null when invalid. */
export function parsePositive(text: string): number | null {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
}
