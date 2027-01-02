import { beforeAll, describe, expect, it } from '@jest/globals';
import type { FoodRecord } from '@thrumwell/db';

import { createTestDatabase } from '@/test/render';

import { parseSpoken } from './spoken';

let foods: FoodRecord[];
beforeAll(() => {
  foods = createTestDatabase().repositories.foods.all();
});
const hear = (text: string) => {
  const s = parseSpoken(text, foods);
  return { ...s, foods: s.foods.map((f) => [f.food.name, f.portion && `${f.portion.quantity} ${f.portion.unit}`]) };
};

describe('spoken food', () => {
  it.each<[string, [string, string | null][]]>([
    ['two idlis, sambar and a cup of coffee', [['Idli', '2 piece'], ['Sambar', null], ['Filter coffee with milk & sugar', '1 cup']]],
    // Speech recognition often leaves out the commas.
    ['I had 2 idly 1 vada coconut chutney', [['Idli', '2 piece'], ['Medu vada', '1 piece'], ['Coconut chutney', null]]],
    ['three chapathi with dal', [['Chapati / roti, plain', '3 piece'], ['Toor dal, cooked', null]]],
    ['chapati with ghee', [['Chapati with ghee', null]]],
    ['half a bowl of curd rice', [['Curd rice', '0.5 bowl']]],
    ['one and a half cups of rice', [['White rice, cooked', '1.5 cup']]],
    ['150 grams of chicken curry', [['Chicken curry', '150 g']]],
    ['200g paneer', [['Paneer', '200 g']]],
    ['two boiled eggs', [['Egg, boiled', '2 piece']]],
    ['chicken 65', [['Chicken fry / chettinad dry', null]]],
    ['rice with sambar', [['White rice, cooked', null], ['Sambar', null]]],
    ['a glass of milk and 2 bananas', [['Milk, toned (3% fat)', '1 glass'], ['Banana', '2 piece']]],
    ['dosa two', [['Dosa, plain', '2 piece']]],
    ['a teaspoon of ghee', [['Ghee', '1 tsp']]],
    ['two spoons of sugar', [['Sugar', '30 g']]],
    ['coffee without sugar', [['Filter coffee with milk & sugar', null]]],
    ['two masala dosas', [['Masala dosa', '2 piece']]],
    ['a plate of chicken biryani', [['Chicken biryani', '1 plate']]],
    ['dosai', [['Dosa, plain', null]]],
    ['tea', [['Tea with milk & sugar', null]]],
  ])('%s', (text, expected) => {
    expect(hear(text)).toEqual({ foods: expected, unknown: [], meal: null });
  });

  it('notices the meal', () => {
    expect(hear('two idlis for breakfast')).toMatchObject({ foods: [['Idli', '2 piece']], meal: 'breakfast' });
  });

  it('never guesses: hands back what it does not know', () => {
    expect(hear('paneer tikka and two idlis')).toMatchObject({ foods: [['Idli', '2 piece']], unknown: ['paneer tikka'] });
    expect(hear('one pizza')).toMatchObject({ foods: [], unknown: ['pizza'] });
    expect(hear('a glass of water')).toMatchObject({ foods: [], unknown: ['water'] });
    expect(hear('two idlis yesterday')).toMatchObject({ unknown: ['idlis yesterday'] });
    expect(hear('')).toEqual({ foods: [], unknown: [], meal: null });
  });

  it('adds up a food said twice, and ignores an impossible amount', () => {
    expect(hear('one idli, sambar and one idli').foods).toEqual([['Idli', '2 piece'], ['Sambar', null]]);
    expect(hear('900 idlis').foods).toEqual([['Idli', null]]);
  });

  it('finds every built-in food by its own name', () => {
    const missed = foods.filter((f) => {
      const name = f.name.replace(/\(.*?\)/g, '').replace(/[,/&]/g, ' ').replace(/ no sugar/, '');
      return parseSpoken(name, foods).foods[0]?.food.id !== f.id;
    });
    expect(missed.map((f) => f.name)).toEqual([]);
  });
});
