import { describe, expect, it } from '@jest/globals';
import { itemFromFood, seedFoodId, type MealType } from '@thrumwell/db';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import FoodTab from '@/app/(tabs)/food';
import FoodDetailScreen from '@/app/food/[foodId]';
import AddFoodScreen from '@/app/food/add';
import { eatenAtFor, shiftDate, todayLocal } from '@/features/food/format';

import { createTestDatabase, createWrapper } from './render';

const routes = { '(tabs)/food': FoodTab, 'food/add': AddFoodScreen, 'food/[foodId]': FoodDetailScreen };
type Handle = ReturnType<typeof createTestDatabase>;
const today = todayLocal();
const yesterday = shiftDate(today, -1);
const button = (name: string | RegExp) => screen.findByRole('button', { name });

function log(handle: Handle, mealType: MealType, localDate: string, ...foods: [string, number, string][]) {
  const items = foods.map(([slug, q, unit]) => itemFromFood(handle.repositories.foods.get(seedFoodId(slug))!, q, unit));
  handle.repositories.diary.addEntry({ localDate, eatenAt: eatenAtFor(localDate), mealType, source: 'manual', items });
}

function open(handle: Handle) {
  const { Wrapper } = createWrapper(handle);
  renderRouter(routes, { initialUrl: `/food/add?meal=breakfast&date=${today}`, wrapper: Wrapper });
}

const breakfast = (handle: Handle) => handle.repositories.diary.day(today).meals[0]!;

describe('quick logging', () => {
  it('logs several foods together in their last portions, after a review', async () => {
    const handle = createTestDatabase();
    log(handle, 'dinner', yesterday, ['idli', 3, 'piece'], ['sambar', 1, 'bowl']);
    open(handle);

    fireEvent.press(await button('Pick Idli'));
    // With something picked, the row itself picks instead of leaving the page.
    fireEvent.press(await screen.findByText(/^Sambar/));
    expect(screen.getByText('2 foods')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Scan a barcode' })).toBeNull();
    expect(breakfast(handle).logs).toHaveLength(0);

    fireEvent.press(await button('Review'));
    fireEvent.press(await button('Increase idli amount'));
    fireEvent.press(await button(/^Add 2 foods · /));

    await waitFor(() => expect(breakfast(handle).logs).toHaveLength(1));
    expect(breakfast(handle).logs[0]!.items.map((i) => [i.quantity, i.unit])).toEqual([[3.5, 'piece'], [1, 'bowl']]);
  });

  it('repeats the last meal in two taps and warns about what is already there', async () => {
    const handle = createTestDatabase();
    log(handle, 'breakfast', yesterday, ['idli', 3, 'piece'], ['sambar', 1, 'bowl']);
    log(handle, 'breakfast', today, ['chapati', 1, 'piece']);
    open(handle);

    fireEvent.press(await screen.findByText('Last breakfast'));
    expect(await screen.findByText(/^Breakfast already has .+ kcal logged/)).toBeTruthy();
    fireEvent.press(await button(/^Add 2 foods · /));
    await waitFor(() => expect(breakfast(handle).logs).toHaveLength(2));
    expect(breakfast(handle).logs.map((l) => l.source).sort()).toEqual(['manual', 'repeat']);
  });

  it('saves nothing when the last food is removed', async () => {
    const handle = createTestDatabase();
    log(handle, 'dinner', yesterday, ['idli', 3, 'piece']);
    open(handle);
    fireEvent.press(await button('Pick Idli'));
    fireEvent.press(await button('Review'));
    fireEvent.press(await button('Remove Idli'));
    await waitFor(() => expect(screen.queryByText('1 food')).toBeNull());
    expect(breakfast(handle).logs).toHaveLength(0);
  });
});
