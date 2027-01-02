import { describe, expect, it } from 'vitest';
import { foodLogs, type MealType } from '../schema.js';
import { seedFoodDatabase, seedFoodId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import { createDiaryRepository, foodKey, itemFromFood, type LogItemInput } from './diary.js';
import { createFoodRepository } from './foods.js';
import { createTemplateRepository } from './templates.js';

function setup() {
  const { db } = openMigratedDb();
  seedFoodDatabase(db);
  const foods = createFoodRepository(db);
  const diary = createDiaryRepository(db);
  return { db, foods, diary, templates: createTemplateRepository(db, diary), food: (s: string) => foods.get(seedFoodId(s))! };
}

const DAY = '2026-12-11';

describe('itemFromFood', () => {
  it('computes nutrition from per-100 g values for serving units and grams', () => {
    const { food } = setup();
    // Idli: 132 kcal / 100 g, 40 g per piece → 3 pieces = 120 g.
    expect(itemFromFood(food('idli'), 3, 'piece')).toMatchObject({
      foodItemId: seedFoodId('idli'), quantity: 3, unit: 'piece', grams: 120,
      calories: 158, proteinG: 5.4, carbsG: 33.6, fatG: 0.6, fiberG: 1.8, verification: 'estimated',
    });
    expect(itemFromFood(food('rice-white'), 200, 'g')).toMatchObject({ grams: 200, calories: 260, carbsG: 56.4 });
  });

  it('converts ounces at a fixed 28.35 g, whatever the serving size', () => {
    const { food } = setup();
    // 4 oz = 113.4 g of rice at 130 kcal / 100 g.
    expect(itemFromFood(food('rice-white'), 4, 'oz')).toMatchObject({ quantity: 4, unit: 'oz', grams: 113.4, calories: 147 });
  });
});

describe('diary', () => {
  it('groups a day by meal in fixed order with per-meal and day totals', () => {
    const { diary, food } = setup();
    diary.addEntry({ localDate: DAY, eatenAt: 2, mealType: 'lunch', source: 'manual', items: [itemFromFood(food('rice-white'), 1, 'cup'), itemFromFood(food('sambar'), 1, 'bowl')] });
    diary.addEntry({ localDate: DAY, eatenAt: 1, mealType: 'breakfast', source: 'manual', items: [itemFromFood(food('idli'), 3, 'piece')] });
    diary.addEntry({ localDate: '2026-12-10', eatenAt: 0, mealType: 'dinner', source: 'manual', items: [itemFromFood(food('chapati'), 2, 'piece')] });

    const d = diary.day(DAY);
    expect(d.meals.map((m) => m.mealType)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect(d.meals[0]!.totals.calories).toBe(158);
    expect(d.meals[1]!.totals.calories).toBe(195 + 99); // 150 g rice, 150 g sambar
    expect(d.meals[2]!.logs).toEqual([]);
    expect(d.totals.calories).toBe(158 + 195 + 99);
    expect(d.itemCount).toBe(3);
  });

  it('rejects an empty entry', () => {
    const { diary } = setup();
    expect(() => diary.addEntry({ localDate: DAY, eatenAt: 0, mealType: 'snack', source: 'manual', items: [] })).toThrow();
  });

  it('recomputes a database food from per-100 g when the quantity changes', () => {
    const { diary, food } = setup();
    const id = diary.addEntry({ localDate: DAY, eatenAt: 0, mealType: 'breakfast', source: 'manual', items: [itemFromFood(food('idli'), 2, 'piece')] });
    const item = diary.getLog(id)!.items[0]!;
    expect(diary.updateItemQuantity(item.id, 100, 'g')).toMatchObject({ quantity: 100, unit: 'g', grams: 100, calories: 132 });
  });

  it('rescales a snapshot item (no database food) linearly', () => {
    const { diary } = setup();
    const ai: LogItemInput = { name: 'Biryani (AI)', quantity: 1, unit: 'plate', grams: 300, calories: 540, proteinG: 24, carbsG: 66, fatG: 19.5, fiberG: 3, verification: 'estimated' };
    const id = diary.addEntry({ localDate: DAY, eatenAt: 0, mealType: 'lunch', source: 'ai', items: [ai] });
    const item = diary.getLog(id)!.items[0]!;
    expect(diary.updateItemQuantity(item.id, 0.5, 'plate')).toMatchObject({ grams: 150, calories: 270, proteinG: 12 });
    // Switching a snapshot item to ounces uses the fixed weight, not grams-per-plate.
    expect(diary.updateItemQuantity(item.id, 2, 'oz')).toMatchObject({ unit: 'oz', grams: 56.7, calories: 102 });
  });

  it('deletes the entry together with its last item', () => {
    const { db, diary, food } = setup();
    const id = diary.addEntry({ localDate: DAY, eatenAt: 0, mealType: 'breakfast', source: 'manual', items: [itemFromFood(food('idli'), 2, 'piece'), itemFromFood(food('sambar'), 1, 'bowl')] });
    const [a, b] = diary.getLog(id)!.items;
    diary.deleteItem(a!.id);
    expect(diary.getLog(id)!.items).toHaveLength(1);
    diary.deleteItem(b!.id);
    expect(diary.getLog(id)).toBeNull();
    expect(db.select().from(foodLogs).all()).toEqual([]);
  });

  it('copies a meal to another day as one entry, optionally scaled', () => {
    const { diary, food } = setup();
    diary.addEntry({ localDate: '2026-12-10', eatenAt: 0, mealType: 'breakfast', source: 'manual', items: [itemFromFood(food('idli'), 3, 'piece')] });
    diary.addEntry({ localDate: '2026-12-10', eatenAt: 1, mealType: 'breakfast', source: 'manual', items: [itemFromFood(food('coffee-milk-sugar'), 1, 'cup')] });
    const id = diary.copyMeal({ localDate: '2026-12-10', mealType: 'breakfast' }, { localDate: DAY, eatenAt: 5, mealType: 'breakfast' });
    const copy = diary.getLog(id!)!;
    expect(copy).toMatchObject({ source: 'repeat', localDate: DAY });
    expect(copy.items.map((i) => i.name)).toEqual(['Idli', 'Filter coffee with milk & sugar']);
    expect(diary.copyMeal({ localDate: '2026-12-01', mealType: 'dinner' }, { localDate: DAY, eatenAt: 5, mealType: 'dinner' })).toBeNull();
  });
});

describe('saved meals (templates)', () => {
  it('saves a meal and logs it again scaled by servings', () => {
    const { diary, templates, food } = setup();
    diary.addEntry({ localDate: DAY, eatenAt: 0, mealType: 'breakfast', source: 'manual', items: [itemFromFood(food('idli'), 3, 'piece'), itemFromFood(food('sambar'), 1, 'bowl')] });
    const t = templates.createFromMeal('Idli sambar', DAY, 'breakfast');
    expect(t.items).toHaveLength(2);

    const logId = templates.log(t.id, { localDate: '2026-12-12', eatenAt: 0, mealType: 'breakfast' }, 2);
    const logged = diary.getLog(logId)!;
    expect(logged.source).toBe('template');
    expect(logged.items[0]).toMatchObject({ name: 'Idli', quantity: 6, grams: 240, calories: 316 });
    expect(templates.get(t.id)!.lastUsedAt).not.toBeNull();
  });

  it('lists favourites first and skips corrupt rows', async () => {
    const { db, diary, templates, food } = setup();
    diary.addEntry({ localDate: DAY, eatenAt: 0, mealType: 'lunch', source: 'manual', items: [itemFromFood(food('curd-rice'), 1, 'bowl')] });
    const a = templates.createFromMeal('A', DAY, 'lunch');
    const b = templates.createFromMeal('B', DAY, 'lunch');
    templates.setFavorite(b.id, true);
    const { mealTemplates } = await import('../schema.js');
    db.insert(mealTemplates).values({ id: 'bad', name: 'Broken', itemsJson: '[{"name":1}]' }).run();
    expect(templates.list().map((t) => t.name)).toEqual(['B', 'A']);
    expect(templates.get('bad')).toBeNull();
    expect(a).toBeTruthy();
  });

  it('refuses to save an empty or unnamed meal', () => {
    const { templates } = setup();
    expect(() => templates.createFromMeal('Nothing', DAY, 'dinner')).toThrow(/at least one item/);
    expect(() => templates.create({ name: '  ', items: [] })).toThrow(/name/);
  });
});

describe('quick logging reads', () => {
  const log = (s: ReturnType<typeof setup>, localDate: string, eatenAt: number, mealType: MealType, ...items: [string, number, string][]) =>
    s.diary.addEntry({ localDate, eatenAt, mealType, source: 'manual', items: items.map(([slug, q, u]) => itemFromFood(s.food(slug), q, u)) });

  it('remembers the latest different portions of a food, newest first', () => {
    const s = setup();
    log(s, '2026-12-07', 1, 'breakfast', ['idli', 5, 'piece']);
    log(s, '2026-12-08', 2, 'breakfast', ['idli', 2, 'piece']);
    log(s, '2026-12-09', 3, 'breakfast', ['idli', 100, 'g'], ['sambar', 1, 'bowl']);
    log(s, '2026-12-10', 4, 'dinner', ['idli', 2, 'piece']);
    const portions = s.diary.recentPortions(2);
    expect(portions.get(foodKey(seedFoodId('idli')))).toEqual([{ quantity: 2, unit: 'piece' }, { quantity: 100, unit: 'g' }]);
    expect(portions.get(foodKey(seedFoodId('sambar')))).toEqual([{ quantity: 1, unit: 'bowl' }]);
    expect(portions.has(foodKey(seedFoodId('chapati')))).toBe(false);
  });

  it('groups earlier meals by their foods and keeps the latest portions', () => {
    const s = setup();
    log(s, '2026-11-10', 1, 'breakfast', ['chapati', 2, 'piece']); // 31 days before: too old
    log(s, '2026-12-08', 2, 'breakfast', ['idli', 3, 'piece'], ['sambar', 1, 'bowl']);
    log(s, '2026-12-09', 3, 'breakfast', ['dosa-masala', 1, 'piece']);
    // The same foods, in two entries and the other order.
    log(s, '2026-12-10', 4, 'breakfast', ['sambar', 2, 'bowl']);
    log(s, '2026-12-10', 5, 'breakfast', ['idli', 4, 'piece']);
    log(s, '2026-12-10', 6, 'dinner', ['chapati', 2, 'piece']);
    log(s, DAY, 7, 'breakfast', ['chapati', 1, 'piece']); // the day itself is not "previous"
    const meals = s.diary.previousMeals('breakfast', DAY);
    expect(meals.map((m) => [m.localDate, m.count, m.items.map((i) => i.quantity)])).toEqual([
      ['2026-12-10', 2, [2, 4]],
      ['2026-12-09', 1, [1]],
    ]);
    expect(s.diary.previousMeals('snack', DAY)).toEqual([]);
  });
});
