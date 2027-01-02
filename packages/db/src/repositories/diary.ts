import {
  foodItemFromPer100g,
  gramsFor,
  gramsPerUnit,
  rescaleItem,
  scaleItem,
  sumMacros,
  type Macros,
} from '@thrumwell/nutrition-core';
import { and, asc, desc, eq, gte, inArray, lt, lte } from 'drizzle-orm';
import type { Db } from '../client.js';
import { toLocalDate } from '../dates.js';
import { newId } from '../ids.js';
import {
  foodItems,
  foodLogItems,
  foodLogs,
  type FoodLogSource,
  type MealType,
  type Verification,
} from '../schema.js';
import type { FoodRecord } from './foods.js';

export const MEAL_TYPES: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export type FoodLog = typeof foodLogs.$inferSelect;
export type FoodLogItem = typeof foodLogItems.$inferSelect;

/** One line to log. Nutrition is a snapshot so history never changes if a food is edited later. */
export interface LogItemInput {
  foodItemId?: string | null;
  productId?: string | null;
  name: string;
  quantity: number;
  unit: string;
  grams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  confidence?: number | null;
  verification: Verification;
}

export interface EntryInput {
  localDate: string;
  eatenAt: number;
  mealType: MealType;
  source: FoodLogSource;
  items: readonly LogItemInput[];
  note?: string | null;
  photoPath?: string | null;
  thumbPath?: string | null;
  aiAnalysisId?: string | null;
}

export interface LogWithItems extends FoodLog {
  items: FoodLogItem[];
}

export interface MealSummary {
  mealType: MealType;
  logs: LogWithItems[];
  totals: Macros;
}

export interface LoggingStreak {
  /** Consecutive days with food logged, ending today — or yesterday while today is still empty. */
  days: number;
  loggedToday: boolean;
}

export interface Portion {
  quantity: number;
  unit: string;
}

/** An earlier meal that can be logged again. */
export interface PreviousMeal {
  /** The latest day it was eaten; `items` are that day's portions. */
  localDate: string;
  items: FoodLogItem[];
  /** On how many days the same foods were eaten, whatever the portions. */
  count: number;
}

/** How portions are looked up: a database food and a scanned product never share an id space. */
export const foodKey = (foodItemId: string) => `food:${foodItemId}`;
export const productKey = (productId: string) => `product:${productId}`;

export interface DaySummary {
  localDate: string;
  meals: MealSummary[];
  totals: Macros;
  itemCount: number;
}

const unitFor = (food: Pick<FoodRecord, 'servingUnit' | 'servingGrams'>, unit: string) => ({
  unit,
  gramsPerUnit: gramsPerUnit(unit, food.servingGrams),
});

/** Build a log line for `quantity` × `unit` of a database food (per-100 g × grams / 100). */
export function itemFromFood(food: FoodRecord, quantity: number, unit: string): LogItemInput {
  const grams = gramsFor(quantity, unitFor(food, unit));
  const n = foodItemFromPer100g(
    food.name,
    {
      calories: food.kcalPer100g,
      proteinG: food.proteinPer100g,
      carbsG: food.carbsPer100g,
      fatG: food.fatPer100g,
      fiberG: food.fiberPer100g,
    },
    grams,
  );
  return {
    foodItemId: food.id,
    name: food.name,
    quantity,
    unit,
    grams: n.portionGrams,
    calories: n.calories,
    proteinG: n.proteinG,
    carbsG: n.carbsG,
    fatG: n.fatG,
    fiberG: n.fiberG,
    verification: food.verification,
  };
}

const toMacros = (i: Pick<FoodLogItem, 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG'>): Macros => ({
  calories: i.calories,
  proteinG: i.proteinG,
  carbsG: i.carbsG,
  fatG: i.fatG,
  fiberG: i.fiberG,
});

const round1 = (n: number) => Math.round(n * 10) / 10;
const roundMacros = (m: Macros): Macros => ({
  calories: Math.round(m.calories),
  proteinG: round1(m.proteinG),
  carbsG: round1(m.carbsG),
  fatG: round1(m.fatG),
  fiberG: round1(m.fiberG),
});

/** Calendar arithmetic (not ms), so DST changes can't skip or repeat a day. */
function previousDate(localDate: string, days = 1): string {
  const [y, m, d] = localDate.split('-').map(Number);
  return toLocalDate(new Date(y!, m! - 1, d! - days));
}

export function createDiaryRepository(db: Db) {
  const insertItems = (tx: Db, logId: string, items: readonly LogItemInput[]) => {
    items.forEach((it, i) => {
      tx.insert(foodLogItems)
        .values({
          id: newId(),
          foodLogId: logId,
          foodItemId: it.foodItemId ?? null,
          productId: it.productId ?? null,
          name: it.name,
          quantity: it.quantity,
          unit: it.unit,
          grams: it.grams,
          calories: Math.round(it.calories),
          proteinG: round1(it.proteinG),
          carbsG: round1(it.carbsG),
          fatG: round1(it.fatG),
          fiberG: round1(it.fiberG),
          confidence: it.confidence ?? null,
          verification: it.verification,
          sortOrder: i,
        })
        .run();
    });
  };

  const logsWithItems = (logs: FoodLog[]): LogWithItems[] => {
    if (logs.length === 0) return [];
    const items = db
      .select()
      .from(foodLogItems)
      .where(
        inArray(
          foodLogItems.foodLogId,
          logs.map((l) => l.id),
        ),
      )
      .orderBy(asc(foodLogItems.sortOrder))
      .all();
    const byLog = new Map<string, FoodLogItem[]>();
    for (const it of items) byLog.set(it.foodLogId, [...(byLog.get(it.foodLogId) ?? []), it]);
    return logs.map((l) => ({ ...l, items: byLog.get(l.id) ?? [] }));
  };

  const repo = {
    /** Create one meal entry with its items, atomically. Returns the log id. */
    addEntry(input: EntryInput): string {
      if (input.items.length === 0) throw new Error('A food entry needs at least one item');
      const id = newId();
      const now = Date.now();
      db.transaction((tx) => {
        tx.insert(foodLogs)
          .values({
            id,
            localDate: input.localDate,
            eatenAt: input.eatenAt,
            mealType: input.mealType,
            source: input.source,
            note: input.note ?? null,
            photoPath: input.photoPath ?? null,
            thumbPath: input.thumbPath ?? null,
            aiAnalysisId: input.aiAnalysisId ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        insertItems(tx, id, input.items);
      });
      return id;
    },

    /** Days in a row with food logged. An empty today doesn't break the streak until the day is over. */
    loggingStreak(today: string): LoggingStreak {
      const dates = db
        .selectDistinct({ d: foodLogs.localDate })
        .from(foodLogs)
        .where(lte(foodLogs.localDate, today))
        .orderBy(desc(foodLogs.localDate))
        .all()
        .map((r) => r.d);
      const loggedToday = dates[0] === today;
      let expected = loggedToday ? today : previousDate(today);
      let days = 0;
      for (const d of dates) {
        if (d !== expected) break;
        days += 1;
        expected = previousDate(expected);
      }
      return { days, loggedToday };
    },

    getLog(id: string): LogWithItems | null {
      const log = db.select().from(foodLogs).where(eq(foodLogs.id, id)).get();
      return log ? logsWithItems([log])[0]! : null;
    },

    getItem(id: string): FoodLogItem | null {
      return db.select().from(foodLogItems).where(eq(foodLogItems.id, id)).get() ?? null;
    },

    /** Everything logged on a local date, grouped by meal in fixed order, with totals. */
    day(localDate: string): DaySummary {
      const logs = logsWithItems(
        db.select().from(foodLogs).where(eq(foodLogs.localDate, localDate)).orderBy(asc(foodLogs.eatenAt)).all(),
      );
      const meals = MEAL_TYPES.map((mealType) => {
        const mealLogs = logs.filter((l) => l.mealType === mealType);
        return {
          mealType,
          logs: mealLogs,
          totals: roundMacros(sumMacros(mealLogs.flatMap((l) => l.items.map(toMacros)))),
        };
      });
      const all = logs.flatMap((l) => l.items);
      return { localDate, meals, totals: roundMacros(sumMacros(all.map(toMacros))), itemCount: all.length };
    },

    /**
     * Change an item's portion. If it came from the food database (and the
     * food still exists) nutrition is recomputed from per-100 g values;
     * otherwise the stored snapshot is rescaled linearly by grams.
     */
    updateItemQuantity(itemId: string, quantity: number, unit: string): FoodLogItem {
      const item = repo.getItem(itemId);
      if (!item) throw new Error('Log item not found');
      const food = item.foodItemId
        ? db.select().from(foodItems).where(eq(foodItems.id, item.foodItemId)).get()
        : undefined;
      let next: LogItemInput;
      if (food) {
        next = { ...itemFromFood(food, quantity, unit), name: item.name, verification: item.verification };
      } else {
        // Weight units are fixed; a serving unit keeps the item's grams per unit.
        const perUnit = gramsPerUnit(unit, item.quantity > 0 ? item.grams / item.quantity : 0);
        const grams = gramsFor(quantity, { unit, gramsPerUnit: perUnit });
        const r = rescaleItem({ name: item.name, portionGrams: item.grams, ...toMacros(item) }, grams);
        next = { ...item, quantity, unit, grams: r.portionGrams, ...toMacros({ ...r }) };
      }
      db.update(foodLogItems)
        .set({
          quantity: next.quantity,
          unit: next.unit,
          grams: next.grams,
          calories: Math.round(next.calories),
          proteinG: round1(next.proteinG),
          carbsG: round1(next.carbsG),
          fatG: round1(next.fatG),
          fiberG: round1(next.fiberG),
        })
        .where(eq(foodLogItems.id, itemId))
        .run();
      db.update(foodLogs).set({ updatedAt: Date.now() }).where(eq(foodLogs.id, item.foodLogId)).run();
      return repo.getItem(itemId)!;
    },

    /** Delete one item; the entry goes too when it was the last item. */
    deleteItem(itemId: string): void {
      db.transaction((tx) => {
        const item = tx.select().from(foodLogItems).where(eq(foodLogItems.id, itemId)).get();
        if (!item) return;
        tx.delete(foodLogItems).where(eq(foodLogItems.id, itemId)).run();
        const left = tx.select({ id: foodLogItems.id }).from(foodLogItems).where(eq(foodLogItems.foodLogId, item.foodLogId)).get();
        if (!left) tx.delete(foodLogs).where(eq(foodLogs.id, item.foodLogId)).run();
      });
    },

    deleteLog(logId: string): void {
      db.delete(foodLogs).where(eq(foodLogs.id, logId)).run();
    },

    /**
     * The latest different portions of each food and product, newest first, by
     * `foodKey` / `productKey`. Looks at the last `rows` logged items only.
     */
    recentPortions(perFood = 3, rows = 1000): Map<string, Portion[]> {
      const logged = db
        .select({
          foodItemId: foodLogItems.foodItemId,
          productId: foodLogItems.productId,
          quantity: foodLogItems.quantity,
          unit: foodLogItems.unit,
        })
        .from(foodLogItems)
        .innerJoin(foodLogs, eq(foodLogs.id, foodLogItems.foodLogId))
        .orderBy(desc(foodLogs.eatenAt), desc(foodLogs.createdAt))
        .limit(rows)
        .all();
      const portions = new Map<string, Portion[]>();
      for (const { foodItemId, productId, quantity, unit } of logged) {
        const key = foodItemId ? foodKey(foodItemId) : productId ? productKey(productId) : null;
        if (!key || quantity <= 0) continue;
        const known = portions.get(key) ?? [];
        if (known.length >= perFood || known.some((p) => p.quantity === quantity && p.unit === unit)) continue;
        portions.set(key, [...known, { quantity, unit }]);
      }
      return portions;
    },

    /** Different meals of one type in the `days` before a date, newest first. Same foods = same meal. */
    previousMeals(mealType: MealType, before: string, days = 30): PreviousMeal[] {
      const logs = logsWithItems(
        db
          .select()
          .from(foodLogs)
          .where(
            and(
              eq(foodLogs.mealType, mealType),
              lt(foodLogs.localDate, before),
              gte(foodLogs.localDate, previousDate(before, days)),
            ),
          )
          .orderBy(desc(foodLogs.localDate), asc(foodLogs.eatenAt))
          .all(),
      );
      const byDate = new Map<string, FoodLogItem[]>();
      for (const l of logs) byDate.set(l.localDate, [...(byDate.get(l.localDate) ?? []), ...l.items]);
      const meals = new Map<string, PreviousMeal>();
      for (const [localDate, items] of byDate) {
        if (items.length === 0) continue;
        const foods = new Set(items.map((i) => i.foodItemId ?? i.productId ?? i.name.toLowerCase()));
        const same = JSON.stringify([...foods].sort());
        const known = meals.get(same);
        if (known) known.count += 1;
        else meals.set(same, { localDate, items, count: 1 });
      }
      return [...meals.values()];
    },

    /** Copy every item of one day's meal into a single new entry (e.g. "same breakfast as yesterday"). */
    copyMeal(
      from: { localDate: string; mealType: MealType },
      to: { localDate: string; eatenAt: number; mealType: MealType },
      factor = 1,
    ): string | null {
      const meal = repo.day(from.localDate).meals.find((m) => m.mealType === from.mealType);
      const items = meal?.logs.flatMap((l) => l.items) ?? [];
      if (items.length === 0) return null;
      return repo.addEntry({ ...to, source: 'repeat', items: items.map((i) => scaleLogItem(i, factor)) });
    },
  };
  return repo;
}

/** Scale a stored item (portion + macros) — for templates and copies. */
export function scaleLogItem(item: LogItemInput, factor: number): LogItemInput {
  if (factor === 1) return { ...item };
  const s = scaleItem({ name: item.name, portionGrams: item.grams, ...toMacros(item) }, factor);
  return {
    ...item,
    quantity: round1(item.quantity * factor),
    grams: s.portionGrams,
    calories: s.calories,
    proteinG: s.proteinG,
    carbsG: s.carbsG,
    fatG: s.fatG,
    fiberG: s.fiberG,
  };
}

export type DiaryRepository = ReturnType<typeof createDiaryRepository>;
