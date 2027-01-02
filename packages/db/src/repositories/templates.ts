import { desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { mealTemplates, type MealType, type Verification } from '../schema.js';
import { scaleLogItem, type DiaryRepository, type LogItemInput } from './diary.js';

export type MealTemplateRow = typeof mealTemplates.$inferSelect;

export interface MealTemplate extends Omit<MealTemplateRow, 'itemsJson'> {
  items: LogItemInput[];
}

const VERIFICATIONS: readonly Verification[] = ['verified', 'estimated', 'user'];
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Strict guard for template items read back from JSON. */
export function isLogItemInput(v: unknown): v is LogItemInput {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.name === 'string' &&
    o.name.length > 0 &&
    typeof o.unit === 'string' &&
    VERIFICATIONS.includes(o.verification as Verification) &&
    [o.quantity, o.grams, o.calories, o.proteinG, o.carbsG, o.fatG, o.fiberG].every(isNum) &&
    (o.foodItemId === undefined || o.foodItemId === null || typeof o.foodItemId === 'string')
  );
}

function parse(row: MealTemplateRow): MealTemplate | null {
  try {
    const raw: unknown = JSON.parse(row.itemsJson);
    if (!Array.isArray(raw) || raw.length === 0 || !raw.every(isLogItemInput)) return null;
    const { itemsJson: _drop, ...rest } = row;
    return { ...rest, items: raw };
  } catch {
    return null;
  }
}

const snapshot = (items: readonly LogItemInput[]): LogItemInput[] =>
  items.map((i) => ({
    foodItemId: i.foodItemId ?? null,
    productId: i.productId ?? null,
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    grams: i.grams,
    calories: i.calories,
    proteinG: i.proteinG,
    carbsG: i.carbsG,
    fatG: i.fatG,
    fiberG: i.fiberG,
    verification: i.verification,
  }));

export function createTemplateRepository(db: Db, diary: DiaryRepository) {
  const repo = {
    /** Saved meals, favourites first, then most recently used. Corrupt rows are skipped. */
    list(): MealTemplate[] {
      return db
        .select()
        .from(mealTemplates)
        .orderBy(desc(mealTemplates.isFavorite), desc(mealTemplates.lastUsedAt), desc(mealTemplates.createdAt))
        .all()
        .map(parse)
        .filter((t): t is MealTemplate => t !== null);
    },

    get(id: string): MealTemplate | null {
      const row = db.select().from(mealTemplates).where(eq(mealTemplates.id, id)).get();
      return row ? parse(row) : null;
    },

    create(input: { name: string; mealType?: MealType | null; items: readonly LogItemInput[]; servings?: number }): MealTemplate {
      const name = input.name.trim();
      if (!name) throw new Error('A saved meal needs a name');
      if (input.items.length === 0) throw new Error('A saved meal needs at least one item');
      const id = newId();
      const now = Date.now();
      db.insert(mealTemplates)
        .values({
          id,
          name,
          mealType: input.mealType ?? null,
          itemsJson: JSON.stringify(snapshot(input.items)),
          servings: Math.max(1, Math.round(input.servings ?? 1)),
          createdAt: now,
          updatedAt: now,
        })
        .run();
      return repo.get(id)!;
    },

    /** Save everything logged for one meal on one day as a reusable meal. */
    createFromMeal(name: string, localDate: string, mealType: MealType): MealTemplate {
      const meal = diary.day(localDate).meals.find((m) => m.mealType === mealType);
      const items = meal?.logs.flatMap((l) => l.items) ?? [];
      return repo.create({ name, mealType, items });
    },

    /**
     * Log a saved meal. `servings` is how many servings to eat; items are
     * scaled by servings / template.servings.
     */
    log(id: string, to: { localDate: string; eatenAt: number; mealType: MealType }, servings = 1): string {
      const t = repo.get(id);
      if (!t) throw new Error('Saved meal not found');
      const factor = servings / t.servings;
      const logId = diary.addEntry({ ...to, source: 'template', items: t.items.map((i) => scaleLogItem(i, factor)) });
      repo.markUsed([id]);
      return logId;
    },

    /** Move saved meals up the list after they were logged as part of a larger entry. */
    markUsed(ids: readonly string[]): void {
      if (ids.length === 0) return;
      db.update(mealTemplates).set({ lastUsedAt: Date.now() }).where(inArray(mealTemplates.id, [...ids])).run();
    },

    setFavorite(id: string, isFavorite: boolean): void {
      db.update(mealTemplates).set({ isFavorite, updatedAt: Date.now() }).where(eq(mealTemplates.id, id)).run();
    },

    rename(id: string, name: string): void {
      if (!name.trim()) throw new Error('A saved meal needs a name');
      db.update(mealTemplates).set({ name: name.trim(), updatedAt: Date.now() }).where(eq(mealTemplates.id, id)).run();
    },

    delete(id: string): void {
      db.delete(mealTemplates).where(eq(mealTemplates.id, id)).run();
    },
  };
  return repo;
}

export type TemplateRepository = ReturnType<typeof createTemplateRepository>;
