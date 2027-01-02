import { describe, expect, it } from '@jest/globals';
import type { FoodRecord, LogItemInput, MealTemplate, PreviousMeal } from '@thrumwell/db';

import { foodPick, portionSteps, removeLine, repeatChoices, setPortion, templatePick, togglePick, trayKcal, trayLines, traySource } from './tray';

const food = (id: string, servingUnit = 'piece', servingGrams = 40) =>
  ({ id, name: id, servingUnit, servingGrams, kcalPer100g: 100, proteinPer100g: 5, carbsPer100g: 10, fatPer100g: 2, fiberPer100g: 1, verification: 'estimated' }) as unknown as FoodRecord;
const item = (quantity: number, unit: string, grams: number, calories = 100): LogItemInput => ({
  name: 'Dal', quantity, unit, grams, calories, proteinG: 6, carbsG: 12, fatG: 3, fiberG: 2, verification: 'estimated',
});
const template = (...items: LogItemInput[]) => ({ id: 't', name: 'Thali', servings: 1, items }) as unknown as MealTemplate;
const meal = (localDate: string, count: number) => ({ localDate, count, items: [] }) as PreviousMeal;

describe('picking a food', () => {
  it('starts from the last portion and offers the default too', () => {
    const line = foodPick(food('idli'), [{ quantity: 3, unit: 'piece' }], 'g').lines[0]!;
    expect(line.item).toMatchObject({ quantity: 3, unit: 'piece', grams: 120, calories: 120 });
    expect(line.portions).toEqual([{ quantity: 3, unit: 'piece' }, { quantity: 1, unit: 'piece' }]);
  });

  it('ignores a portion in a serving unit the food no longer has', () => {
    const line = foodPick(food('idli'), [{ quantity: 2, unit: 'bowl' }], 'g').lines[0]!;
    expect(line.portions).toEqual([{ quantity: 1, unit: 'piece' }]);
  });
});

describe('the tray', () => {
  it('picks, unpicks and drops a pick with its last food', () => {
    const idli = foodPick(food('idli'), undefined, 'g');
    const thali = templatePick(template(item(1, 'bowl', 200), item(2, 'bowl', 400)));
    const tray = togglePick(togglePick([], idli), thali);
    expect(trayLines(tray)).toHaveLength(3);
    expect(trayKcal(tray)).toBe(240);
    expect(traySource(tray)).toBe('manual');
    expect(togglePick(tray, idli).map((p) => p.id)).toEqual(['template:t']);
    expect(traySource(togglePick(tray, idli))).toBe('template');
    expect(removeLine(tray, 'food:idli').map((p) => p.id)).toEqual(['template:t']);
    expect(trayLines(removeLine(tray, 'template:t:0'))).toHaveLength(2);
  });

  it('scales from the original, so going down and up again changes nothing', () => {
    let tray = [templatePick(template(item(1, 'bowl', 200)))];
    for (const quantity of [0.5, 0.25, 1.5, 1]) tray = setPortion(tray, 'template:t:0', { quantity, unit: 'bowl' });
    expect(trayLines(tray)[0]!.item).toMatchObject({ quantity: 1, grams: 200, calories: 100, proteinG: 6 });
  });

  it('steps grams by 10 and servings by half, within 5 kg', () => {
    expect(portionSteps(item(150, 'g', 150))).toEqual({ step: 10, min: 10, max: 5000 });
    expect(portionSteps(item(0.25, 'bowl', 50))).toEqual({ step: 0.5, min: 0.25, max: 25 });
  });
});

describe('meals to log again', () => {
  const choices = (...m: PreviousMeal[]) => repeatChoices(m).map((c) => [c.meal.localDate, c.usual]);

  it('offers the usual meal first, and the last one when it differs', () => {
    expect(choices()).toEqual([]);
    expect(choices(meal('12-10', 1), meal('12-09', 2))).toEqual([['12-10', false]]);
    expect(choices(meal('12-10', 1), meal('12-09', 4))).toEqual([['12-09', true], ['12-10', false]]);
    expect(choices(meal('12-10', 4), meal('12-09', 1))).toEqual([['12-10', true]]);
  });
});
