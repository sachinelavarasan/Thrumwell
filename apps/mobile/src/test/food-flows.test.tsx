import { describe, expect, it } from '@jest/globals';
import { itemFromFood, seedFoodId, type MealType } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactTestInstance } from 'react-test-renderer';

import FoodTab from '@/app/(tabs)/food';
import FoodDetailScreen from '@/app/food/[foodId]';
import AddFoodScreen from '@/app/food/add';
import CustomFoodScreen from '@/app/food/custom';
import EditLogItemScreen from '@/app/food/item/[itemId]';
import SaveMealScreen from '@/app/food/save-meal';
import TemplateScreen from '@/app/food/template/[templateId]';
import { mealTime } from '@/features/food/diary';
import { dateLabel, eatenAtFor, shiftDate, todayLocal } from '@/features/food/format';

import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/food': FoodTab,
  'food/add': AddFoodScreen,
  'food/[foodId]': FoodDetailScreen,
  'food/custom': CustomFoodScreen,
  'food/item/[itemId]': EditLogItemScreen,
  'food/template/[templateId]': TemplateScreen,
  'food/save-meal': SaveMealScreen,
};

function onboardedDb() {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const plan = suggestPlan({ sex: 'male', birthYear, heightCm: 180, weightKg: 80, activityLevel: 'moderate', goalType: 'cut' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', sex: 'male', birthYear, heightCm: 180, activityLevel: 'moderate' },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
    weightKg: 80,
  });
  return handle;
}

type Handle = ReturnType<typeof createTestDatabase>;

function logSeed(handle: Handle, slug: string, quantity: number, unit: string, mealType: MealType, localDate = todayLocal()) {
  const { foods, diary } = handle.repositories;
  const food = foods.get(seedFoodId(slug))!;
  diary.addEntry({
    localDate,
    eatenAt: eatenAtFor(localDate),
    mealType,
    source: 'manual',
    items: [itemFromFood(food, quantity, unit)],
  });
  return itemFromFood(food, quantity, unit);
}

const meal = (handle: Handle, mealType: MealType, date = todayLocal()) =>
  handle.repositories.diary.day(date).meals.find((m) => m.mealType === mealType)!;

describe('food diary', () => {
  it('shows totals against the goal and an empty, honest diary', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    expect(await screen.findByText(/^Today, /)).toBeTruthy();
    const target = handle.repositories.profile.getGoal()!.calorieTarget;
    expect(await screen.findByLabelText(`Eaten 0 of ${target} kilocalories`)).toBeTruthy();
    for (const m of ['Breakfast', 'Lunch', 'Dinner', 'Snacks']) expect(screen.getByText(m)).toBeTruthy();
    // Can't page into the future.
    expect(screen.queryByRole('button', { name: 'Next day' })).toBeNull();
  });

  it('searches, picks a portion and logs it — totals update', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Add food to breakfast' }));
    fireEvent.changeText(await screen.findByLabelText('Search foods'), 'idly');
    fireEvent.press(await screen.findByText('Idli'));

    // Defaults to one serving (1 piece = 40 g).
    expect(await screen.findByLabelText('53 kilocalories')).toBeTruthy();
    fireEvent.changeText(await screen.findByLabelText('Amount'), '3');
    const expected = itemFromFood(handle.repositories.foods.get(seedFoodId('idli'))!, 3, 'piece');
    expect(await screen.findByLabelText(`${expected.calories} kilocalories`)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Add to breakfast' }));

    expect(await screen.findByText('3 pieces · 120 g')).toBeTruthy();
    expect(meal(handle, 'breakfast').totals.calories).toBe(expected.calories);
    expect(handle.repositories.diary.day(todayLocal()).totals.proteinG).toBe(expected.proteinG);
  });

  it('switching unit keeps the same amount of food', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: `/food/${encodeURIComponent(seedFoodId('idli'))}`, wrapper: Wrapper });

    fireEvent.changeText(await screen.findByLabelText('Amount'), '2');
    fireEvent.press(screen.getByRole('radio', { name: 'grams' }));
    expect(screen.getByLabelText('Amount').props.value).toBe('80');
  });

  it('rejects an invalid amount', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: `/food/${encodeURIComponent(seedFoodId('idli'))}?meal=breakfast`, wrapper: Wrapper });

    fireEvent.changeText(await screen.findByLabelText('Amount'), '0');
    expect(await screen.findByText('Enter a number greater than 0')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to breakfast' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('edits a logged quantity and deletes the entry', async () => {
    const handle = onboardedDb();
    logSeed(handle, 'idli', 2, 'piece', 'breakfast');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    fireEvent.press(await screen.findByText('Idli'));
    fireEvent.changeText(await screen.findByLabelText('Amount'), '4');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('4 pieces · 160 g')).toBeTruthy();
    const four = itemFromFood(handle.repositories.foods.get(seedFoodId('idli'))!, 4, 'piece');
    expect(meal(handle, 'breakfast').totals.calories).toBe(four.calories);

    fireEvent.press(screen.getByText('Idli'));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete entry' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(screen.queryByText('Idli')).toBeNull());
    expect(handle.repositories.diary.day(todayLocal()).itemCount).toBe(0);
  });

  it('copies a past meal to today', async () => {
    const handle = onboardedDb();
    const yesterday = shiftDate(todayLocal(), -1);
    const logged = logSeed(handle, 'dosa-plain', 2, 'piece', 'breakfast', yesterday);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: /^Yesterday, / }));
    expect(await screen.findByText(/^Yesterday, /)).toBeTruthy();
    fireEvent.press(await screen.findByRole('button', { name: 'Copy breakfast to today' }));

    expect(await screen.findByText('Breakfast copied to today.')).toBeTruthy();
    expect(meal(handle, 'breakfast').totals.calories).toBe(logged.calories);
    expect(meal(handle, 'breakfast', yesterday).totals.calories).toBe(logged.calories);
  });
});

describe('diary layout', () => {
  it('shows what was eaten, the calories per meal and each macro against its target', async () => {
    const handle = onboardedDb();
    const b = logSeed(handle, 'idli', 3, 'piece', 'breakfast');
    const l = logSeed(handle, 'dal-toor', 1, 'bowl', 'lunch');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    expect(await screen.findByLabelText(/^Eaten [1-9]/)).toBeTruthy();
    for (const item of [b, l]) expect(screen.getByText(new RegExp(`^${item.calories} kcal · `))).toBeTruthy();
    const goal = handle.repositories.profile.getGoal()!;
    const protein = Math.round(handle.repositories.diary.day(todayLocal()).totals.proteinG);
    expect(screen.getByLabelText(`Protein ${protein} of ${goal.proteinTargetG} g`)).toBeTruthy();
  });

  it('says how far over target the day is', async () => {
    const handle = onboardedDb();
    const item = logSeed(handle, 'chicken-biryani', 6, 'plate', 'dinner');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });
    const over = item.calories - handle.repositories.profile.getGoal()!.calorieTarget;
    expect(await screen.findByText(`${over.toLocaleString('en-US')} kcal over`)).toBeTruthy();
  });

  it('shows the last seven days in the strip, ending today', async () => {
    const { Wrapper } = createWrapper();
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });
    const today = todayLocal();
    const labels = (await screen.findAllByRole('button', { name: /, nothing logged$/ })).map((b: ReactTestInstance) => b.props.accessibilityLabel);
    expect(labels).toEqual([6, 5, 4, 3, 2, 1, 0].map((n) => `${dateLabel(shiftDate(today, -n), today)}, nothing logged`));
  });

  it('opens a day from the week strip and refreshes it after a change', async () => {
    const handle = onboardedDb();
    // A full week back, so every day in the strip is in the past.
    const past = shiftDate(todayLocal(), -7);
    const logged = logSeed(handle, 'idli', 2, 'piece', 'breakfast', past);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/food?date=${past}`, wrapper: Wrapper });

    const day = await screen.findByRole('button', { name: `${dateLabel(past)}, ${logged.calories} kcal` });
    expect(day.props.accessibilityState).toMatchObject({ selected: true });
    const others = screen.getAllByRole('button', { name: /, nothing logged$/ });
    expect(others).toHaveLength(6);
    fireEvent.press(others[0]!);
    await waitFor(() => expect(screen.queryByText('Idli')).toBeNull());

    fireEvent.press(screen.getByRole('button', { name: `${dateLabel(past)}, ${logged.calories} kcal` }));
    fireEvent.press(await screen.findByText('Idli'));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete entry' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: /, nothing logged$/ })).toHaveLength(7));
  });

  it('shows the meal photo, and the icon again if the file is gone', async () => {
    const handle = onboardedDb();
    const item = itemFromFood(handle.repositories.foods.get(seedFoodId('idli'))!, 2, 'piece');
    handle.repositories.diary.addEntry({
      localDate: todayLocal(), eatenAt: Date.now(), mealType: 'lunch', source: 'ai', photoPath: 'file:///meal.jpg', items: [item],
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    expect(await screen.findByText('Estimated from your photo. Tap a food to adjust it.')).toBeTruthy();
    fireEvent(screen.getByLabelText('Photo of lunch'), 'error', { nativeEvent: { error: 'missing' } });
    await waitFor(() => expect(screen.queryByLabelText('Photo of lunch')).toBeNull());
    expect(screen.getByText('Idli')).toBeTruthy();
  });

  it('only shows a time for meals logged on the day itself', () => {
    const { diary } = onboardedDb().repositories;
    const summary = (localDate: string, createdAt: number) => {
      const base = diary.day(localDate).meals[0]!;
      return { ...base, logs: [{ localDate, createdAt, eatenAt: new Date(2026, 11, 19, 8, 20).getTime() }] } as unknown as typeof base;
    };
    const day = new Date(2026, 11, 19, 8, 20).getTime();
    expect(mealTime(summary('2026-12-19', day))).toMatch(/^8:20\sAM$/);
    expect(mealTime(summary('2026-12-19', day + 2 * 86_400_000))).toBeNull();
  });
});

describe('Food sections', () => {
  it('narrows the library and stars a food from the list', async () => {
    const handle = onboardedDb();
    logSeed(handle, 'dal-toor', 1, 'bowl', 'lunch');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food?tab=foods', wrapper: Wrapper });

    expect(await screen.findByText('Toor dal, cooked')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Favorites' }));
    expect(await screen.findByText(/^No favorites yet/)).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Recent' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Add Toor dal, cooked to favorites' }));
    expect(await screen.findByRole('button', { name: 'Remove Toor dal, cooked from favorites' })).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Favorites' }));
    expect(await screen.findByText('Toor dal, cooked')).toBeTruthy();
    expect(handle.repositories.foods.isFavorite(seedFoodId('dal-toor'))).toBe(true);
  });

  it('logs from Foods and returns to the diary with the new entry', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('radio', { name: 'Foods' }));
    fireEvent.changeText(await screen.findByLabelText('Search foods'), 'idly');
    fireEvent.press(await screen.findByText('Idli'));
    fireEvent.press(await screen.findByRole('button', { name: /^Add to (breakfast|lunch|dinner|snacks)$/ }));
    expect(await screen.findByText('1 piece · 40 g')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Diary' }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it('says which day it adds to when the diary is on another day', async () => {
    const handle = onboardedDb();
    const past = shiftDate(todayLocal(), -1);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/food?date=${past}&tab=foods`, wrapper: Wrapper });

    expect(await screen.findByText('Adding to Yesterday, the day open in your diary.')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Search foods'), 'idly');
    fireEvent.press(await screen.findByText('Idli'));
    fireEvent.press(await screen.findByRole('button', { name: /^Add to (breakfast|lunch|dinner|snacks)$/ }));
    await waitFor(() => expect(handle.repositories.diary.day(past).itemCount).toBe(1));
    expect(await screen.findByText(/^Yesterday, /)).toBeTruthy();
  });

  it('lists saved meals with their foods, and explains an empty list', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food?tab=meals', wrapper: Wrapper });
    expect(await screen.findByText('No saved meals yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open diary' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Add food to breakfast' }));
    expect(await screen.findByLabelText('Search foods')).toBeTruthy();
  });

  it('opens a saved meal from Meals', async () => {
    const handle = onboardedDb();
    const item = itemFromFood(handle.repositories.foods.get(seedFoodId('idli'))!, 3, 'piece');
    handle.repositories.templates.create({ name: 'Quick idlis', items: [item] });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food?tab=meals', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^Quick idlis, ${item.calories} kcal, .+ Idli$`) }));
    expect(await screen.findByRole('button', { name: /^Log to / })).toBeTruthy();
  });
});

describe('favorites and recents', () => {
  it('favorites a food and offers favorites and recents before searching', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/food/${encodeURIComponent(seedFoodId('chapati'))}`, wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Add to favorites' }));
    expect(await screen.findByRole('button', { name: 'Remove from favorites' })).toBeTruthy();
    expect(handle.repositories.foods.isFavorite(seedFoodId('chapati'))).toBe(true);
  });

  it('lists favorites and recent foods on the add screen', async () => {
    const handle = onboardedDb();
    logSeed(handle, 'dal-toor', 1, 'bowl', 'lunch');
    handle.repositories.foods.setFavorite(seedFoodId('chapati'), true);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food/add', wrapper: Wrapper });

    expect(await screen.findByText('Favorites')).toBeTruthy();
    expect(screen.getByText('Chapati / roti, plain')).toBeTruthy();
    expect(screen.getByText('Recent')).toBeTruthy();
    expect(screen.getByText('Toor dal, cooked')).toBeTruthy();
  });
});

describe('custom foods', () => {
  it('creates a food from a failed search (per serving) and logs it', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food/add?meal=snack', wrapper: Wrapper });

    fireEvent.changeText(await screen.findByLabelText('Search foods'), 'Paati laddu');
    expect(await screen.findByText('No foods match “Paati laddu”')).toBeTruthy();
    fireEvent.press(screen.getAllByRole('button', { name: 'Create custom food' })[0]!);

    expect((await screen.findByLabelText('Name')).props.value).toBe('Paati laddu');
    fireEvent.changeText(screen.getByLabelText('Serving unit'), 'piece');
    fireEvent.changeText(screen.getByLabelText('Serving size'), '40');
    fireEvent.press(screen.getByRole('radio', { name: 'Per serving' }));
    fireEvent.changeText(screen.getByLabelText('Calories per 1 piece'), '180');
    fireEvent.changeText(screen.getByLabelText('Protein'), '4');
    fireEvent.changeText(screen.getByLabelText('Carbs'), '22');
    fireEvent.changeText(screen.getByLabelText('Fat'), '8');
    fireEvent.press(screen.getByRole('button', { name: 'Save food' }));

    // Straight to logging it, already on Snacks.
    fireEvent.press(await screen.findByRole('button', { name: 'Add to snacks' }));
    expect(await screen.findByText('1 piece · 40 g')).toBeTruthy();

    const [food] = handle.repositories.foods.customFoods();
    expect(food).toMatchObject({
      name: 'Paati laddu',
      kcalPer100g: 450,
      proteinPer100g: 10,
      fatPer100g: 20,
      verification: 'user',
    });
    expect(meal(handle, 'snack').totals.calories).toBe(180);
  });

  it('validates impossible nutrition', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/food/custom', wrapper: Wrapper });

    fireEvent.changeText(await screen.findByLabelText('Name'), 'Typo');
    fireEvent.changeText(screen.getByLabelText('Calories per 100 g'), '2000');
    fireEvent.press(screen.getByRole('button', { name: 'Save food' }));
    expect(await screen.findByText(/more than 900 kcal per 100 g/)).toBeTruthy();
  });
});

describe('saved meals', () => {
  it('saves a meal and logs it again with more servings', async () => {
    const handle = onboardedDb();
    const a = logSeed(handle, 'idli', 3, 'piece', 'breakfast');
    const b = logSeed(handle, 'dal-toor', 0.5, 'bowl', 'breakfast');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Save breakfast as a meal' }));
    expect((await screen.findByLabelText('Name')).props.value).toBe('My breakfast');
    fireEvent.changeText(screen.getByLabelText('Name'), 'Idli & dal');
    fireEvent.press(screen.getByRole('button', { name: 'Save meal' }));

    await waitFor(() => expect(handle.repositories.templates.list()).toHaveLength(1));

    fireEvent.press(await screen.findByRole('button', { name: 'Add food to dinner' }));
    fireEvent.press(await screen.findByText('Idli & dal'));
    fireEvent.press(await screen.findByRole('button', { name: 'Increase servings' }));
    fireEvent.press(screen.getByRole('button', { name: 'Increase servings' }));
    expect(screen.getByLabelText('Servings: 2')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Log to dinner' }));

    await waitFor(() => expect(meal(handle, 'dinner').logs).toHaveLength(1));
    const dinner = meal(handle, 'dinner').totals.calories;
    expect(Math.abs(dinner - 2 * (a.calories + b.calories))).toBeLessThanOrEqual(2);
    expect(meal(handle, 'dinner').logs[0]!.source).toBe('template');
  });
});
