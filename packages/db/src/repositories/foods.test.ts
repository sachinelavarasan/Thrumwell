import { describe, expect, it } from 'vitest';
import { seedFoodDatabase, seedFoodId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import { createDiaryRepository, itemFromFood } from './diary.js';
import { createFoodRepository, type CustomFoodInput } from './foods.js';

function setup() {
  const { db } = openMigratedDb();
  seedFoodDatabase(db);
  return { db, foods: createFoodRepository(db), diary: createDiaryRepository(db) };
}

const custom: CustomFoodInput = {
  name: 'Protein shake (homemade)', servingUnit: 'glass', servingGrams: 300,
  kcalPer100g: 70.44, proteinPer100g: 8.06, carbsPer100g: 6, fatPer100g: 1.5, fiberPer100g: 0.5,
};

describe('food search', () => {
  it('finds by name, ranking name-prefix matches first', () => {
    const { foods } = setup();
    const r = foods.search('dosa').map((f) => f.name);
    expect(r[0]).toBe('Dosa, plain');
    expect(r).toEqual(expect.arrayContaining(['Masala dosa', 'Rava dosa', 'Ragi dosa']));
  });

  it('finds by regional / alternative names', () => {
    const { foods } = setup();
    expect(foods.search('thayir').map((f) => f.name)).toEqual(expect.arrayContaining(['Curd (whole milk)', 'Curd rice']));
    expect(foods.search('kambu').map((f) => f.name)).toEqual(expect.arrayContaining(['Kambu koozh', 'Bajra roti']));
  });

  it('requires every word to match, case-insensitively', () => {
    const { foods } = setup();
    expect(foods.search('RAGI dosa').map((f) => f.name)).toEqual(['Ragi dosa']);
  });

  it('treats LIKE wildcards literally', () => {
    const { foods } = setup();
    // Unescaped, '%%x' and 'r_ce' would match almost anything / "rice".
    expect(foods.search('%%x')).toEqual([]);
    expect(foods.search('r_ce')).toEqual([]);
    // A literal '%' still matches names that contain one.
    const pct = foods.search('3%');
    expect(pct.length).toBeGreaterThan(0);
    expect(pct.every((f) => `${f.name} ${f.altNames}`.includes('3%'))).toBe(true);
  });

  it('boosts foods you log often among equal matches', () => {
    const { foods, diary } = setup();
    const before = foods.search('rice').map((f) => f.id);
    const curdRice = foods.get(seedFoodId('curd-rice'))!;
    for (let i = 0; i < 3; i++) {
      diary.addEntry({ localDate: '2026-12-11', eatenAt: i, mealType: 'lunch', source: 'manual', items: [itemFromFood(curdRice, 1, 'bowl')] });
    }
    const after = foods.search('rice').map((f) => f.id);
    expect(after.indexOf(curdRice.id)).toBeLessThan(before.indexOf(curdRice.id));
  });

  it('excludes archived foods and returns nothing for an empty query', () => {
    const { foods } = setup();
    const f = foods.createCustom(custom);
    expect(foods.search('protein shake')).toHaveLength(1);
    foods.archiveCustom(f.id);
    expect(foods.search('protein shake')).toHaveLength(0);
    expect(foods.search('   ')).toEqual([]);
  });
});

describe('custom foods', () => {
  it('are stored as user-entered with rounded values', () => {
    const { foods } = setup();
    const f = foods.createCustom(custom);
    expect(f).toMatchObject({ source: 'user', verification: 'user', isCustom: true, kcalPer100g: 70, proteinPer100g: 8.1 });
  });

  it('can be edited, but seed foods cannot', () => {
    const { foods } = setup();
    const f = foods.createCustom(custom);
    expect(foods.updateCustom(f.id, { ...custom, name: 'Shake' }).name).toBe('Shake');
    expect(() => foods.updateCustom(seedFoodId('idli'), custom)).toThrow(/Only custom/);
    expect(() => foods.archiveCustom(seedFoodId('idli'))).toThrow(/Only custom/);
  });
});

describe('favorites and recents', () => {
  it('toggles favorites idempotently', () => {
    const { foods } = setup();
    foods.setFavorite(seedFoodId('idli'), true);
    foods.setFavorite(seedFoodId('idli'), true);
    expect(foods.favorites().map((f) => f.name)).toEqual(['Idli']);
    expect(foods.isFavorite(seedFoodId('idli'))).toBe(true);
    foods.setFavorite(seedFoodId('idli'), false);
    expect(foods.favorites()).toEqual([]);
  });

  it('lists distinct recently logged foods, newest first', () => {
    const { foods, diary } = setup();
    const log = (slug: string, at: number) =>
      diary.addEntry({ localDate: '2026-12-11', eatenAt: at, mealType: 'breakfast', source: 'manual', items: [itemFromFood(foods.get(seedFoodId(slug))!, 1, 'g')] });
    log('idli', 1);
    log('sambar', 2);
    log('idli', 3);
    expect(foods.recent().map((f) => f.name)).toEqual(['Idli', 'Sambar']);
  });
});
