import { foodItemFromPer100g, gramsFor, gramsPerUnit } from '@thrumwell/nutrition-core';
import { desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { newId } from '../ids.js';
import { foodFavorites, foodLogItems, foodLogs, foodProducts, type Verification } from '../schema.js';
import type { LogItemInput } from './diary.js';

export type ProductRecord = typeof foodProducts.$inferSelect;

/** A product as looked up (Open Food Facts) or as edited by the user. Per 100 g. */
export interface ProductInput {
  barcode: string;
  name: string;
  brand: string | null;
  servingGrams: number | null;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  imageUrl?: string | null;
}

/** The unit a product's serving is logged in when it has a serving size. */
export const PRODUCT_SERVING_UNIT = 'serving';

/**
 * Open Food Facts values come from the package label, so they're shown as
 * verified; once the user edits them they're user-entered.
 */
export const productVerification = (p: Pick<ProductRecord, 'source'>): Verification =>
  p.source === 'user' ? 'user' : 'verified';

const r1 = (n: number) => Math.round(n * 10) / 10;
const clean = (p: ProductInput) => ({
  name: p.name.trim().slice(0, 120),
  brand: p.brand?.trim() || null,
  servingGrams: p.servingGrams && p.servingGrams > 0 ? r1(p.servingGrams) : null,
  kcalPer100g: Math.round(p.kcalPer100g),
  proteinPer100g: r1(p.proteinPer100g),
  carbsPer100g: r1(p.carbsPer100g),
  fatPer100g: r1(p.fatPer100g),
  fiberPer100g: r1(p.fiberPer100g),
});

/** Log line for `quantity` × unit ('g' or 'serving') of a product. */
export function itemFromProduct(product: ProductRecord, quantity: number, unit: string): LogItemInput {
  const grams = gramsFor(quantity, { unit, gramsPerUnit: gramsPerUnit(unit, product.servingGrams ?? 100) });
  const n = foodItemFromPer100g(
    product.name,
    {
      calories: product.kcalPer100g,
      proteinG: product.proteinPer100g,
      carbsG: product.carbsPer100g,
      fatG: product.fatPer100g,
      fiberG: product.fiberPer100g,
    },
    grams,
  );
  return {
    productId: product.id,
    name: product.brand ? `${product.name} (${product.brand})` : product.name,
    quantity,
    unit,
    grams: n.portionGrams,
    calories: n.calories,
    proteinG: n.proteinG,
    carbsG: n.carbsG,
    fatG: n.fatG,
    fiberG: n.fiberG,
    verification: productVerification(product),
  };
}

/** Barcode product cache: looked-up products are kept so re-scans work offline. */
export function createProductRepository(db: Db) {
  const get = (id: string): ProductRecord | null =>
    db.select().from(foodProducts).where(eq(foodProducts.id, id)).get() ?? null;
  const byBarcode = (barcode: string): ProductRecord | null =>
    db.select().from(foodProducts).where(eq(foodProducts.barcode, barcode.trim())).get() ?? null;

  return {
    get,
    byBarcode,

    /**
     * Cache a lookup result. A product the user has edited keeps their values
     * (only the fetch time is refreshed).
     */
    saveLookup(p: ProductInput, now: number = Date.now()): ProductRecord {
      const existing = byBarcode(p.barcode);
      if (existing?.source === 'user') {
        db.update(foodProducts).set({ fetchedAt: now }).where(eq(foodProducts.id, existing.id)).run();
        return get(existing.id)!;
      }
      const values = { ...clean(p), imageUrl: p.imageUrl ?? null, source: 'off' as const, fetchedAt: now, updatedAt: now };
      if (existing) {
        db.update(foodProducts).set(values).where(eq(foodProducts.id, existing.id)).run();
        return get(existing.id)!;
      }
      const id = newId();
      db.insert(foodProducts).values({ id, barcode: p.barcode.trim(), ...values, createdAt: now }).run();
      return get(id)!;
    },

    /** Add a product by hand (not found online) or correct a looked-up one. */
    saveManual(p: ProductInput, now: number = Date.now()): ProductRecord {
      const existing = byBarcode(p.barcode);
      const values = { ...clean(p), source: 'user' as const, updatedAt: now };
      if (existing) {
        db.update(foodProducts).set(values).where(eq(foodProducts.id, existing.id)).run();
        return get(existing.id)!;
      }
      const id = newId();
      db.insert(foodProducts).values({ id, barcode: p.barcode.trim(), ...values, imageUrl: null, createdAt: now }).run();
      return get(id)!;
    },

    /** Products by most recently used (logged), then most recently saved. */
    recent(limit = 10): ProductRecord[] {
      const lastEaten = sql<number>`MAX(${foodLogs.eatenAt})`;
      const logged = db
        .select({ id: foodLogItems.productId, lastEaten })
        .from(foodLogItems)
        .innerJoin(foodLogs, eq(foodLogs.id, foodLogItems.foodLogId))
        .where(sql`${foodLogItems.productId} IS NOT NULL`)
        .groupBy(foodLogItems.productId)
        .orderBy(desc(lastEaten))
        .limit(limit)
        .all()
        .map((r) => r.id!);
      const saved = db.select({ id: foodProducts.id }).from(foodProducts).orderBy(desc(foodProducts.updatedAt)).limit(limit).all().map((r) => r.id);
      return [...new Set([...logged, ...saved])]
        .slice(0, limit)
        .map(get)
        .filter((p): p is ProductRecord => p !== null);
    },

    favorites(): ProductRecord[] {
      return db
        .select({ p: foodProducts })
        .from(foodFavorites)
        .innerJoin(foodProducts, eq(foodProducts.id, foodFavorites.productId))
        .orderBy(foodProducts.name)
        .all()
        .map((r) => r.p);
    },

    isFavorite(productId: string): boolean {
      return !!db.select({ id: foodFavorites.id }).from(foodFavorites).where(eq(foodFavorites.productId, productId)).get();
    },

    setFavorite(productId: string, favorite: boolean): void {
      if (favorite) db.insert(foodFavorites).values({ id: newId(), productId }).onConflictDoNothing().run();
      else db.delete(foodFavorites).where(eq(foodFavorites.productId, productId)).run();
    },
  };
}

export type ProductRepository = ReturnType<typeof createProductRepository>;
