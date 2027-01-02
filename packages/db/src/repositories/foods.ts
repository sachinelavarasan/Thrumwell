import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { foodCategories, foodFavorites, foodItems, foodLogItems, foodLogs } from '../schema.js';

export type FoodRecord = typeof foodItems.$inferSelect;
export type FoodCategory = typeof foodCategories.$inferSelect;

export interface CustomFoodInput {
  name: string;
  altNames?: string;
  categoryId?: string | null;
  servingUnit: string;
  servingGrams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Escape LIKE wildcards so user input matches literally (used with ESCAPE '\'). */
function likeEscape(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export function normalizeQuery(q: string): string[] {
  return q.toLowerCase().trim().split(/\s+/).filter(Boolean);
}

function normalizeCustom(input: CustomFoodInput) {
  return {
    name: input.name.trim(),
    altNames: (input.altNames ?? '').toLowerCase().trim(),
    categoryId: input.categoryId ?? null,
    servingUnit: input.servingUnit.trim() || 'g',
    servingGrams: input.servingUnit.trim() === 'g' ? 1 : round1(input.servingGrams),
    kcalPer100g: Math.round(input.kcalPer100g),
    proteinPer100g: round1(input.proteinPer100g),
    carbsPer100g: round1(input.carbsPer100g),
    fatPer100g: round1(input.fatPer100g),
    fiberPer100g: round1(input.fiberPer100g),
  };
}

export function createFoodRepository(db: Db) {
  const usage = sql<number>`(SELECT COUNT(*) FROM ${foodLogItems} WHERE ${foodLogItems.foodItemId} = ${foodItems.id})`;

  return {
    /**
     * Local search over name + alternative names. Every word must match;
     * ranked: name starts with query → a word in name starts with it →
     * alternative name match → anywhere; then by how often it was logged.
     */
    search(query: string, limit = 40): FoodRecord[] {
      const tokens = normalizeQuery(query);
      if (tokens.length === 0) return [];
      const haystack = sql`(lower(${foodItems.name}) || ' ' || ${foodItems.altNames})`;
      const conditions = tokens.map((t) => sql`${haystack} LIKE ${`%${likeEscape(t)}%`} ESCAPE '\\'`);
      const q = likeEscape(tokens.join(' '));
      const rank = sql`CASE
        WHEN lower(${foodItems.name}) LIKE ${`${q}%`} ESCAPE '\\' THEN 0
        WHEN lower(${foodItems.name}) LIKE ${`% ${q}%`} ESCAPE '\\' THEN 1
        WHEN ${foodItems.altNames} LIKE ${`${q}%`} ESCAPE '\\' OR ${foodItems.altNames} LIKE ${`% ${q}%`} ESCAPE '\\' THEN 2
        ELSE 3 END`;
      return db
        .select()
        .from(foodItems)
        .where(and(eq(foodItems.archived, false), ...conditions))
        .orderBy(rank, desc(usage), asc(foodItems.name))
        .limit(limit)
        .all();
    },

    /** Every food that can be logged, for matching what was said. */
    all(): FoodRecord[] {
      return db.select().from(foodItems).where(eq(foodItems.archived, false)).orderBy(sql`rowid`).all();
    },

    get(id: string): FoodRecord | null {
      return db.select().from(foodItems).where(eq(foodItems.id, id)).get() ?? null;
    },

    categories(): FoodCategory[] {
      return db.select().from(foodCategories).orderBy(asc(foodCategories.sortOrder)).all();
    },

    byCategory(categoryId: string): FoodRecord[] {
      return db
        .select()
        .from(foodItems)
        .where(and(eq(foodItems.categoryId, categoryId), eq(foodItems.archived, false)))
        .orderBy(asc(foodItems.name))
        .all();
    },

    customFoods(): FoodRecord[] {
      return db
        .select()
        .from(foodItems)
        .where(and(eq(foodItems.isCustom, true), eq(foodItems.archived, false)))
        .orderBy(asc(foodItems.name))
        .all();
    },

    createCustom(input: CustomFoodInput): FoodRecord {
      const id = newId();
      const now = Date.now();
      db.insert(foodItems)
        .values({ id, ...normalizeCustom(input), source: 'user', verification: 'user', isCustom: true, createdAt: now, updatedAt: now })
        .run();
      return this.get(id)!;
    },

    /** Only custom foods are editable; seed foods are reference data. */
    updateCustom(id: string, input: CustomFoodInput): FoodRecord {
      const existing = this.get(id);
      if (!existing?.isCustom) throw new Error('Only custom foods can be edited');
      db.update(foodItems).set({ ...normalizeCustom(input), updatedAt: Date.now() }).where(eq(foodItems.id, id)).run();
      return this.get(id)!;
    },

    /** Hide a custom food from search; past log items keep their snapshot. */
    archiveCustom(id: string): void {
      const existing = this.get(id);
      if (!existing?.isCustom) throw new Error('Only custom foods can be removed');
      db.update(foodItems).set({ archived: true, updatedAt: Date.now() }).where(eq(foodItems.id, id)).run();
    },

    /** Distinct foods from the most recent log entries. */
    recent(limit = 15): FoodRecord[] {
      const lastEaten = sql<number>`MAX(${foodLogs.eatenAt})`;
      const rows = db
        .select({ id: foodLogItems.foodItemId, lastEaten })
        .from(foodLogItems)
        .innerJoin(foodLogs, eq(foodLogs.id, foodLogItems.foodLogId))
        .where(sql`${foodLogItems.foodItemId} IS NOT NULL`)
        .groupBy(foodLogItems.foodItemId)
        .orderBy(desc(lastEaten))
        .limit(limit)
        .all();
      return rows
        .map((r) => (r.id ? this.get(r.id) : null))
        .filter((f): f is FoodRecord => f !== null && !f.archived);
    },

    favorites(): FoodRecord[] {
      return db
        .select({ food: foodItems })
        .from(foodFavorites)
        .innerJoin(foodItems, eq(foodItems.id, foodFavorites.foodItemId))
        .where(eq(foodItems.archived, false))
        .orderBy(asc(foodItems.name))
        .all()
        .map((r) => r.food);
    },

    isFavorite(foodItemId: string): boolean {
      return !!db.select({ id: foodFavorites.id }).from(foodFavorites).where(eq(foodFavorites.foodItemId, foodItemId)).get();
    },

    setFavorite(foodItemId: string, favorite: boolean): void {
      if (favorite) {
        db.insert(foodFavorites).values({ id: newId(), foodItemId }).onConflictDoNothing().run();
      } else {
        db.delete(foodFavorites).where(eq(foodFavorites.foodItemId, foodItemId)).run();
      }
    },
  };
}

export type FoodRepository = ReturnType<typeof createFoodRepository>;
