import {
  foodKey,
  itemFromFood,
  itemFromProduct,
  PRODUCT_SERVING_UNIT,
  productKey,
  scaleLogItem,
  type FoodLogSource,
  type FoodRecord,
  type LogItemInput,
  type MealTemplate,
  type Portion,
  type PreviousMeal,
  type ProductRecord,
} from '@thrumwell/db';
import type { FoodWeightUnit } from '@thrumwell/nutrition-core';

import { defaultPortion, MAX_GRAMS } from './portion';

/** Foods picked on Add food, kept until they are reviewed and logged together as one entry. */

export interface TrayLine {
  key: string;
  item: LogItemInput;
  /** Portions offered as shortcuts, the picked one included. Empty for lines of an earlier or saved meal. */
  portions: Portion[];
  /** The same food in another amount, always worked out from the original so changes don't add up rounding. */
  build: (quantity: number, unit: string) => LogItemInput;
}

/** What one tap picks: a single food, or a whole meal. */
export interface TrayPick {
  id: string;
  name: string;
  source: FoodLogSource;
  templateId?: string;
  lines: TrayLine[];
}

const samePortion = (a: Portion, b: Portion) => a.quantity === b.quantity && a.unit === b.unit;

/** The last portions that still make sense for the food (its serving may have been edited since), then the default. */
function portionChoices(recent: readonly Portion[] | undefined, servingUnit: string | null, fallback: Portion): Portion[] {
  const valid = (recent ?? []).filter((p) => p.unit === 'g' || p.unit === 'oz' || p.unit === servingUnit);
  return valid.some((p) => samePortion(p, fallback)) ? valid : [...valid, fallback];
}

function single(id: string, source: FoodLogSource, portions: Portion[], build: TrayLine['build']): TrayPick {
  const item = build(portions[0]!.quantity, portions[0]!.unit);
  return { id, name: item.name, source, lines: [{ key: id, item, portions, build }] };
}

export function foodPick(food: FoodRecord, recent: readonly Portion[] | undefined, weight: FoodWeightUnit): TrayPick {
  const portions = portionChoices(recent, food.servingUnit, defaultPortion(food, weight));
  return single(foodKey(food.id), 'manual', portions, (q, unit) => itemFromFood(food, q, unit));
}

export function productPick(product: ProductRecord, recent: readonly Portion[] | undefined, weight: FoodWeightUnit): TrayPick {
  const serving = product.servingGrams ? PRODUCT_SERVING_UNIT : null;
  const fallback = serving ? { quantity: 1, unit: serving } : defaultPortion({ servingUnit: 'g' }, weight);
  const pick = single(productKey(product.id), 'barcode', portionChoices(recent, serving, fallback), (q, unit) =>
    itemFromProduct(product, q, unit),
  );
  return { ...pick, name: product.name };
}

const mealLines = (id: string, items: readonly LogItemInput[]): TrayLine[] =>
  items.map((item, i) => ({
    key: `${id}:${i}`,
    item,
    portions: [],
    build: (q) => (item.quantity > 0 ? { ...scaleLogItem(item, q / item.quantity), quantity: q } : item),
  }));

export function templatePick(t: MealTemplate): TrayPick {
  const id = `template:${t.id}`;
  return { id, name: t.name, source: 'template', templateId: t.id, lines: mealLines(id, t.items) };
}

export function previousMealPick(meal: PreviousMeal, name: string): TrayPick {
  const id = `meal:${meal.localDate}:${meal.items[0]?.id ?? ''}`;
  return { id, name, source: 'repeat', lines: mealLines(id, meal.items) };
}

/** Eaten on this many of the last 30 days makes a meal "usual". */
const USUAL_DAYS = 3;

/** The latest meal, and the one eaten most often when that is a different one. */
export function repeatChoices(meals: readonly PreviousMeal[]): { meal: PreviousMeal; usual: boolean }[] {
  const last = meals[0];
  if (!last) return [];
  const most = meals.reduce((a, b) => (b.count > a.count ? b : a));
  const usual = most.count >= USUAL_DAYS ? most : null;
  if (!usual || usual === last) return [{ meal: last, usual: usual === last }];
  return [
    { meal: usual, usual: true },
    { meal: last, usual: false },
  ];
}

// ───────────────────────────── changes ─────────────────────────────

export const togglePick = (tray: readonly TrayPick[], pick: TrayPick): TrayPick[] =>
  tray.some((p) => p.id === pick.id) ? tray.filter((p) => p.id !== pick.id) : [...tray, pick];

export const setPortion = (tray: readonly TrayPick[], key: string, { quantity, unit }: Portion): TrayPick[] =>
  tray.map((p) => ({ ...p, lines: p.lines.map((l) => (l.key === key ? { ...l, item: l.build(quantity, unit) } : l)) }));

/** A pick goes too when its last food is removed. */
export const removeLine = (tray: readonly TrayPick[], key: string): TrayPick[] =>
  tray.map((p) => ({ ...p, lines: p.lines.filter((l) => l.key !== key) })).filter((p) => p.lines.length > 0);

// ───────────────────────────── reads ─────────────────────────────

export const trayLines = (tray: readonly TrayPick[]) => tray.flatMap((p) => p.lines);
export const trayKcal = (tray: readonly TrayPick[]) => trayLines(tray).reduce((s, l) => s + l.item.calories, 0);

/** Where the entry came from, when everything in it came from the same place. */
export const traySource = (tray: readonly TrayPick[]): FoodLogSource =>
  tray.length > 0 && tray.every((p) => p.source === tray[0]!.source) ? tray[0]!.source : 'manual';

/** − / + for a portion: 10 g at a time, otherwise half a unit. Never changes direction at the limits. */
export function portionSteps(item: LogItemInput): { step: number; min: number; max: number } {
  const step = item.unit === 'g' || item.unit === 'ml' ? 10 : 0.5;
  const perUnit = item.quantity > 0 ? item.grams / item.quantity : 0;
  const most = perUnit > 0 ? Math.floor(MAX_GRAMS / perUnit / step) * step : 99;
  return { step, min: Math.min(step, item.quantity), max: Math.max(most, item.quantity) };
}
