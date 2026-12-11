import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  exercises,
  foodFavorites,
  foodItems,
  foodLogItems,
  foodLogs,
  profiles,
  workoutSets,
  workouts,
} from './schema.js';
import { openMigratedDb } from './test/memory-db.js';

const food = {
  id: 'f1',
  name: 'Idli',
  kcalPer100g: 132,
  proteinPer100g: 4.4,
  carbsPer100g: 26,
  fatPer100g: 0.6,
  source: 'seed' as const,
  verification: 'estimated' as const,
};

const log = {
  id: 'l1',
  localDate: '2026-12-11',
  eatenAt: 1_765_000_000_000,
  mealType: 'breakfast' as const,
  source: 'manual' as const,
};

const item = {
  id: 'i1',
  foodLogId: 'l1',
  name: 'Idli',
  quantity: 2,
  unit: 'piece',
  grams: 80,
  calories: 106,
  proteinG: 3.5,
  carbsG: 20.8,
  fatG: 0.5,
  verification: 'estimated' as const,
};

describe('schema constraints', () => {
  it('fills integer created/updated timestamps by default', () => {
    const { db } = openMigratedDb();
    db.insert(profiles)
      .values({ id: 'p', sex: 'female', birthYear: 1995, heightCm: 160, activityLevel: 'light' })
      .run();
    const row = db.select().from(profiles).get()!;
    expect(Number.isInteger(row.createdAt)).toBe(true);
    expect(Math.abs(row.createdAt - Date.now())).toBeLessThan(5_000);
  });

  it('rejects a log item whose parent log does not exist', () => {
    const { db } = openMigratedDb();
    expect(() => db.insert(foodLogItems).values(item).run()).toThrow(/FOREIGN KEY/);
  });

  it('cascades deleting a log to its items', () => {
    const { db } = openMigratedDb();
    db.insert(foodLogs).values(log).run();
    db.insert(foodLogItems).values(item).run();
    db.delete(foodLogs).where(eq(foodLogs.id, 'l1')).run();
    expect(db.select().from(foodLogItems).all()).toEqual([]);
  });

  it('keeps the log item (set null) when its food item is deleted', () => {
    const { db } = openMigratedDb();
    db.insert(foodItems).values(food).run();
    db.insert(foodLogs).values(log).run();
    db.insert(foodLogItems).values({ ...item, foodItemId: 'f1' }).run();
    db.delete(foodItems).where(eq(foodItems.id, 'f1')).run();
    const kept = db.select().from(foodLogItems).get()!;
    expect(kept.foodItemId).toBeNull();
    expect(kept.calories).toBe(106);
  });

  it('blocks deleting an exercise that has logged sets', () => {
    const { db } = openMigratedDb();
    db.insert(exercises).values({ id: 'e1', name: 'Bench press', category: 'chest', kind: 'strength' }).run();
    db.insert(workouts).values({ id: 'w1', localDate: '2026-12-11', startedAt: 1, type: 'strength' }).run();
    db.insert(workoutSets).values({ id: 's1', workoutId: 'w1', exerciseId: 'e1', setIndex: 0, reps: 8, weightKg: 60 }).run();
    expect(() => db.delete(exercises).where(eq(exercises.id, 'e1')).run()).toThrow(/FOREIGN KEY/);
  });

  it('requires a favorite to point at exactly one of food item / product', () => {
    const { db } = openMigratedDb();
    db.insert(foodItems).values(food).run();
    expect(() => db.insert(foodFavorites).values({ id: 'fav0' }).run()).toThrow(/CHECK/);
    db.insert(foodFavorites).values({ id: 'fav1', foodItemId: 'f1' }).run();
    expect(() => db.insert(foodFavorites).values({ id: 'fav2', foodItemId: 'f1' }).run()).toThrow(/UNIQUE/);
  });
});
