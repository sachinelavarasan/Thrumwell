import { and, eq, ne, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../client.js';
import { appSettings, exercises, foodCategories, foodItems } from '../schema.js';
import { EXERCISE_SEED_VERSION, SEED_CARDIO, SEED_STRENGTH } from './exercises.js';
import { FOOD_SEED_VERSION, SEED_CATEGORIES, SEED_FOODS } from './foods.js';

const VERSION_KEY = '__food_seed_version';
const EXERCISE_VERSION_KEY = '__exercise_seed_version';

export const seedFoodId = (slug: string) => `seed:${slug}`;
export const seedCategoryId = (slug: string) => `cat:${slug}`;

export const seedExerciseId = (slug: string) => `ex:${slug}`;

function installedVersion(db: Db, key = VERSION_KEY): number {
  const row = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
  const n = row ? Number(JSON.parse(row.value)) : 0;
  return Number.isFinite(n) ? n : 0;
}

/**
 * Install / update the bundled food database. Idempotent and versioned: runs
 * only when FOOD_SEED_VERSION is newer than what's installed. Touches only
 * seed rows (`seed:*` ids) — custom foods and log history are never changed.
 * Seed foods dropped from the bundle are archived, not deleted, so past log
 * items keep their link.
 */
export function seedFoodDatabase(db: Db): { updated: boolean; version: number } {
  if (installedVersion(db) >= FOOD_SEED_VERSION) return { updated: false, version: installedVersion(db) };
  const now = Date.now();
  db.transaction((tx) => {
    SEED_CATEGORIES.forEach((c, i) => {
      const values = { id: seedCategoryId(c.slug), slug: c.slug, name: c.name, sortOrder: i };
      tx.insert(foodCategories)
        .values(values)
        .onConflictDoUpdate({ target: foodCategories.id, set: { name: c.name, sortOrder: i } })
        .run();
    });

    for (const [slug, name, altNames, category, servingUnit, servingGrams, kcal, p, c, f, fib] of SEED_FOODS) {
      const values = {
        name,
        altNames,
        categoryId: seedCategoryId(category),
        servingUnit,
        servingGrams,
        kcalPer100g: kcal,
        proteinPer100g: p,
        carbsPer100g: c,
        fatPer100g: f,
        fiberPer100g: fib,
        source: 'seed' as const,
        verification: 'estimated' as const,
        isCustom: false,
        archived: false,
        updatedAt: now,
      };
      tx.insert(foodItems)
        .values({ id: seedFoodId(slug), ...values, createdAt: now })
        .onConflictDoUpdate({ target: foodItems.id, set: values })
        .run();
    }

    const current = SEED_FOODS.map(([slug]) => seedFoodId(slug));
    tx.update(foodItems)
      .set({ archived: true, updatedAt: now })
      .where(and(eq(foodItems.source, 'seed'), notInArray(foodItems.id, current)))
      .run();

    tx.insert(appSettings)
      .values({ key: VERSION_KEY, value: JSON.stringify(FOOD_SEED_VERSION), updatedAt: now })
      .onConflictDoUpdate({ target: appSettings.key, set: { value: JSON.stringify(FOOD_SEED_VERSION), updatedAt: now } })
      .run();
  });
  return { updated: true, version: FOOD_SEED_VERSION };
}


/**
 * Install / update the bundled exercise library (same rules as foods): only
 * `ex:*` rows change; custom exercises are untouched; dropped seed exercises
 * are archived so past workouts keep their link. A seed entry whose name is
 * already taken by a custom exercise is skipped rather than clobbering it.
 */
export function seedExerciseDatabase(db: Db): { updated: boolean; version: number } {
  const installed = installedVersion(db, EXERCISE_VERSION_KEY);
  if (installed >= EXERCISE_SEED_VERSION) return { updated: false, version: installed };
  const now = Date.now();
  const rows = [
    ...SEED_STRENGTH.map(([slug, name, category]) => ({ slug, name, category, kind: 'strength' as const, metKey: null })),
    ...SEED_CARDIO.map(([slug, name, activity]) => ({ slug, name, category: 'cardio' as const, kind: 'cardio' as const, metKey: activity })),
  ];
  db.transaction((tx) => {
    for (const { slug, ...r } of rows) {
      const id = seedExerciseId(slug);
      const clash = tx
        .select({ id: exercises.id })
        .from(exercises)
        .where(and(sql`lower(${exercises.name}) = lower(${r.name})`, ne(exercises.id, id)))
        .get();
      if (clash) continue;
      const values = { ...r, isCustom: false, archived: false, updatedAt: now };
      tx.insert(exercises)
        .values({ id, ...values, createdAt: now })
        .onConflictDoUpdate({ target: exercises.id, set: values })
        .run();
    }
    const current = rows.map((r) => seedExerciseId(r.slug));
    tx.update(exercises)
      .set({ archived: true, updatedAt: now })
      .where(and(eq(exercises.isCustom, false), notInArray(exercises.id, current)))
      .run();
    const value = JSON.stringify(EXERCISE_SEED_VERSION);
    tx.insert(appSettings)
      .values({ key: EXERCISE_VERSION_KEY, value, updatedAt: now })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: now } })
      .run();
  });
  return { updated: true, version: EXERCISE_SEED_VERSION };
}

/** Run every bundled-data seeder (cheap no-op when up to date). */
export function seedDatabase(db: Db): void {
  seedFoodDatabase(db);
  seedExerciseDatabase(db);
}
