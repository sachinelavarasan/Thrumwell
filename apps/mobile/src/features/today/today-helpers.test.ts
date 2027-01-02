import { describe, expect, it } from '@jest/globals';
import type { MealTemplate, MealType } from '@thrumwell/db';


import { nextMealToLog, suggestMeals } from './suggestions';

const saved = (id: string, mealType: MealType | null, calories: number, proteinG: number, servings = 1) =>
  ({ id, name: id, mealType, servings, items: [{ calories, proteinG, carbsG: 0, fatG: 0, fiberG: 0 }] }) as unknown as MealTemplate;
const ids = (list: { id: string }[]) => list.map((s) => s.id);

describe('nextMealToLog', () => {
  const meals = (...logged: MealType[]) =>
    (['breakfast', 'lunch', 'dinner', 'snack'] as const).map((mealType) => ({ mealType, logs: logged.includes(mealType) ? [1] : [] }));

  it('picks this time of day, else the next empty meal, never an earlier one', () => {
    expect(nextMealToLog(meals(), 8)).toBe('breakfast');
    expect(nextMealToLog(meals('lunch'), 13)).toBe('snack');
    expect(nextMealToLog(meals('lunch', 'snack'), 13)).toBe('dinner');
    expect(nextMealToLog(meals('dinner'), 20)).toBeNull();
  });
});

describe('suggestMeals', () => {
  const left = { mealType: 'dinner' as const, kcalLeft: 600, proteinLeftG: 30 };

  it('keeps only meals that fit, best protein first', () => {
    const list = [saved('low', 'dinner', 300, 10), saved('big', 'dinner', 601, 50), saved('good', 'lunch', 600, 28)];
    expect(suggestMeals(list, left)).toEqual([
      { id: 'good', name: 'good', calories: 600, proteinG: 28, leavesKcal: 0 },
      { id: 'low', name: 'low', calories: 300, proteinG: 10, leavesKcal: 300 },
    ]);
  });

  it('ignores breakfasts and snacks at dinner, and counts one serving', () => {
    expect(ids(suggestMeals([saved('b', 'breakfast', 200, 20), saved('any', null, 1000, 40, 2)], left))).toEqual(['any']);
  });

  it('does not reward protein beyond what is left, so favourites keep their place', () => {
    expect(ids(suggestMeals([saved('fav', 'dinner', 500, 30), saved('more', 'dinner', 500, 45)], left))).toEqual(['fav', 'more']);
  });

  it('suggests nothing once the day is over target', () => {
    expect(suggestMeals([saved('a', 'dinner', 100, 5)], { ...left, kcalLeft: -50 })).toEqual([]);
  });
});
