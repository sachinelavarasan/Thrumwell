import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { foodItems } from '../schema.js';
import { openMigratedDb } from '../test/memory-db.js';
import { FOOD_SEED_VERSION, SEED_CATEGORIES, SEED_FOODS } from './foods.js';
import { seedFoodDatabase, seedFoodId } from './seed.js';

describe('seed data', () => {
  it('has unique slugs, known categories and positive servings', () => {
    const cats = new Set(SEED_CATEGORIES.map((c) => c.slug));
    expect(new Set(SEED_FOODS.map((f) => f[0])).size).toBe(SEED_FOODS.length);
    for (const f of SEED_FOODS) {
      expect(cats.has(f[3])).toBe(true);
      expect(f[5]).toBeGreaterThan(0);
    }
  });

  it('is energy-consistent: kcal ≈ 4·protein + 4·carbs + 9·fat (catches typos)', () => {
    for (const [slug, , , , , , kcal, p, c, f] of SEED_FOODS) {
      const est = 4 * p + 4 * c + 9 * f;
      expect({ slug, ok: Math.abs(est - kcal) <= Math.max(25, kcal * 0.12) }).toEqual({ slug, ok: true });
    }
  });

  it('covers the Indian staples named in the plan', () => {
    const names = SEED_FOODS.map((f) => `${f[1]} ${f[2]}`.toLowerCase()).join(' | ');
    for (const term of ['rice', 'idli', 'dosa', 'chapati', 'ragi', 'kambu', 'millet', 'sundal', 'chickpea', 'dal', 'egg', 'chicken', 'fish', 'paneer', 'curd', 'milk']) {
      expect(names).toContain(term);
    }
  });
});

describe('seedFoodDatabase', () => {
  it('installs every food as estimated seed data', () => {
    const { db } = openMigratedDb();
    expect(seedFoodDatabase(db)).toEqual({ updated: true, version: FOOD_SEED_VERSION });
    const rows = db.select().from(foodItems).all();
    expect(rows).toHaveLength(SEED_FOODS.length);
    expect(rows.every((r) => r.source === 'seed' && r.verification === 'estimated' && !r.isCustom)).toBe(true);
  });

  it('is idempotent and skips when already at this version', () => {
    const { db } = openMigratedDb();
    seedFoodDatabase(db);
    expect(seedFoodDatabase(db)).toEqual({ updated: false, version: FOOD_SEED_VERSION });
    expect(db.select().from(foodItems).all()).toHaveLength(SEED_FOODS.length);
  });

  it('never touches custom foods and archives seed foods dropped from the bundle', async () => {
    const { db } = openMigratedDb();
    const { createFoodRepository } = await import('../repositories/foods.js');
    seedFoodDatabase(db);
    const custom = createFoodRepository(db).createCustom({
      name: 'Amma’s sambar', servingUnit: 'bowl', servingGrams: 150,
      kcalPer100g: 80, proteinPer100g: 3, carbsPer100g: 10, fatPer100g: 3, fiberPer100g: 2,
    });
    db.insert(foodItems).values({
      id: seedFoodId('discontinued'), name: 'Old seed food', kcalPer100g: 1, proteinPer100g: 0,
      carbsPer100g: 0, fatPer100g: 0, source: 'seed', verification: 'estimated',
    }).run();
    // Force a re-sync, as a newer app version would.
    db.delete((await import('../schema.js')).appSettings).run();
    seedFoodDatabase(db);

    expect(db.select().from(foodItems).where(eq(foodItems.id, custom.id)).get()).toMatchObject({ name: 'Amma’s sambar', archived: false });
    expect(db.select().from(foodItems).where(eq(foodItems.id, seedFoodId('discontinued'))).get()!.archived).toBe(true);
  });
});
