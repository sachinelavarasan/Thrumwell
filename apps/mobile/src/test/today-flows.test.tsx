import { describe, expect, it } from '@jest/globals';
import { itemFromFood, seedFoodId, workouts, type MealType } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import FoodTab from '@/app/(tabs)/food';
import TodayScreen from '@/app/(tabs)/index';
import AddFoodScreen from '@/app/food/add';
import TemplateScreen from '@/app/food/template/[templateId]';
import DailyGoalsScreen from '@/app/settings/daily-goals';
import LogWeightScreen from '@/app/weight/log';
import { eatenAtFor, shiftDate, todayLocal } from '@/features/food/format';

import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/index': TodayScreen,
  '(tabs)/food': FoodTab,
  '(tabs)/profile': () => <Text>Profile screen</Text>,
  'food/add': AddFoodScreen,
  'food/template/[templateId]': TemplateScreen,
  'settings/daily-goals': DailyGoalsScreen,
  'weight/log': LogWeightScreen,
};

const DAY = 86_400_000;
const birthYear = new Date().getFullYear() - 30;
const body = { sex: 'male' as const, birthYear, heightCm: 180, activityLevel: 'moderate' as const };

/** Onboarded a week ago at 80 kg with suggested targets. */
function onboardedDb() {
  const handle = createTestDatabase();
  const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'cut' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', ...body },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
    weightKg: 80,
    now: new Date(Date.now() - 7 * DAY),
  });
  return handle;
}

type Handle = ReturnType<typeof createTestDatabase>;

function logSeed(handle: Handle, slug: string, quantity: number, unit: string, mealType: MealType, localDate = todayLocal()) {
  const food = handle.repositories.foods.get(seedFoodId(slug))!;
  const item = itemFromFood(food, quantity, unit);
  handle.repositories.diary.addEntry({ localDate, eatenAt: eatenAtFor(localDate), mealType, source: 'manual', items: [item] });
  return item;
}

const fmt = (n: number) => n.toLocaleString('en-US');

describe('Today dashboard', () => {
  it('greets by name and shows an honest empty day', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    expect(await screen.findByRole('header', { name: /^Good .+, Ravi$/ })).toBeTruthy();
    const target = handle.repositories.profile.getGoal()!.calorieTarget;
    expect(await screen.findByLabelText(`${fmt(target)} kilocalories left`)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /, nothing logged\. Add food$/ })).toHaveLength(4);
    expect(screen.getByLabelText('Steps: —')).toBeTruthy();
    expect(screen.getByText(/No workouts logged/)).toBeTruthy();
    expect(await screen.findByLabelText('Latest weight 80 kg')).toBeTruthy();
    expect(screen.getByText('Log another weigh-in to see your trend.')).toBeTruthy();
  });

  it('keeps exercise out of the remaining calories', async () => {
    const handle = onboardedDb();
    const a = logSeed(handle, 'dosa-masala', 2, 'piece', 'breakfast');
    const b = logSeed(handle, 'chicken-biryani', 1, 'plate', 'lunch');
    handle.db
      .insert(workouts)
      .values({ id: 'w1', localDate: todayLocal(), startedAt: Date.now(), type: 'cardio', durationMin: 40, estCalories: 320 })
      .run();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    const eaten = a.calories + b.calories;
    const target = handle.repositories.profile.getGoal()!.calorieTarget;
    expect(await screen.findByLabelText(`${fmt(target - eaten)} kilocalories left`)).toBeTruthy();
    expect(screen.getByLabelText(`Eaten: ${fmt(eaten)}`)).toBeTruthy();
    expect(screen.getByLabelText('Exercise: 320, estimate')).toBeTruthy();
    expect(screen.getByRole('button', { name: /40 min · ≈ 320 kcal/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Breakfast, .+ kcal, Masala dosa$/ })).toBeTruthy();
    expect(screen.getByText(/exercise isn.t added back/)).toBeTruthy();
  });

  it('says when the day is over target', async () => {
    const handle = onboardedDb();
    const target = handle.repositories.profile.getGoal()!.calorieTarget;
    const item = logSeed(handle, 'chicken-biryani', 6, 'plate', 'dinner');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    expect(await screen.findByLabelText(`${fmt(item.calories - target)} kilocalories over target`)).toBeTruthy();
    expect(screen.getByText('kcal over')).toBeTruthy();
  });

  it('quick actions are all enabled; Quick add opens add food', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    expect((await screen.findByRole('button', { name: 'Snap meal' })).props.accessibilityState).toMatchObject({
      disabled: false,
    });
    for (const name of ['Barcode', 'Weigh in']) {
      expect(screen.getByRole('button', { name }).props.accessibilityState).toMatchObject({ disabled: false });
    }
    fireEvent.press(screen.getByRole('button', { name: 'Quick add' }));
    expect(await screen.findByLabelText('Search foods')).toBeTruthy();
  });

  it('opens the diary on the selected day', async () => {
    const handle = onboardedDb();
    logSeed(handle, 'idli', 2, 'piece', 'breakfast', shiftDate(todayLocal(), -1));
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: /^Yesterday, / }));
    expect(await screen.findByRole('button', { name: /^Breakfast, .+ kcal, Idli$/ })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open diary' }));

    expect(await screen.findByText('2 pieces · 80 g')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy breakfast to today' })).toBeTruthy();
  });
});

describe('meals on Today', () => {
  it('opens the diary from a logged meal', async () => {
    const handle = onboardedDb();
    logSeed(handle, 'idli', 2, 'piece', 'breakfast');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: /^Breakfast, .+ Idli$/ }));
    expect(await screen.findByText('2 pieces · 80 g')).toBeTruthy();
  });

  it('goes straight to adding food from an empty meal', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Dinner, nothing logged. Add food' }));
    expect(await screen.findByLabelText('Search foods')).toBeTruthy();
  });

  it('lists every workout when a day has several', async () => {
    const handle = onboardedDb();
    for (const [id, durationMin] of [['w1', 40], ['w2', 25]] as const) {
      handle.db.insert(workouts).values({ id, localDate: todayLocal(), startedAt: Date.now(), type: 'cardio', durationMin, estCalories: 200 }).run();
    }
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });
    expect(await screen.findByRole('button', { name: /40 min/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /25 min/ })).toBeTruthy();
  });
});

describe('water on Today', () => {
  it('counts glasses, undoes the last one, and keeps days apart', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    expect(await screen.findByLabelText('Water: 0 litres')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove last drink' })).toBeNull();
    const add = () => fireEvent.press(screen.getByRole('button', { name: 'Add a 250 ml glass of water' }));
    add();
    expect(await screen.findByLabelText('Water: 0.25 litres')).toBeTruthy();
    add();
    expect(await screen.findByLabelText('Water: 0.5 litres')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Remove last drink' }));
    expect(await screen.findByLabelText('Water: 0.25 litres')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: /^Yesterday, / }));
    expect(await screen.findByLabelText('Water: 0 litres')).toBeTruthy();
    expect(handle.repositories.water.dayTotalMl(todayLocal())).toBe(250);
  });

  it('sets an optional goal from Daily goals', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    const router = renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Set a water goal' }));
    fireEvent.changeText(await screen.findByLabelText('Water goal'), '2.5');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(handle.repositories.settings.get('dailyWaterGoalMl')).toBe(2500));
    await waitFor(() => expect(router.getPathname()).toBe('/'));
  });
});

describe('activity goals', () => {
  it('checks every goal, then sets and clears them together', async () => {
    const handle = onboardedDb();
    handle.repositories.settings.set('dailyStepsGoal', 9000);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/daily-goals', wrapper: Wrapper });
    const get = handle.repositories.settings.get;

    fireEvent.changeText(await screen.findByLabelText('Distance goal'), '7,5');
    fireEvent.changeText(screen.getByLabelText('Steps goal'), '');
    fireEvent.changeText(screen.getByLabelText('Active energy goal'), '20');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter 50–5,000 kcal, or leave it empty.')).toBeTruthy();
    // One wrong field: nothing is saved yet.
    expect(get('dailyDistanceGoalKm')).toBe(0);
    expect(get('dailyStepsGoal')).toBe(9000);

    fireEvent.changeText(screen.getByLabelText('Active energy goal'), '400');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Profile screen')).toBeTruthy();
    expect(get('dailyDistanceGoalKm')).toBe(7.5);
    expect(get('dailyActiveKcalGoal')).toBe(400);
    expect(get('dailyStepsGoal')).toBe(0);
  });
});

describe('suggestions and streak on Today', () => {
  const saveMeal = (handle: Handle, name: string, calories: number, proteinG: number) =>
    handle.repositories.templates.create({
      name,
      items: [{ name, quantity: 1, unit: 'plate', grams: 300, calories, proteinG, carbsG: 40, fatG: 10, fiberG: 5, verification: 'user' }],
    });

  it('offers saved meals that fit and opens the one tapped', async () => {
    const handle = onboardedDb();
    saveMeal(handle, 'Paneer and rotis', 600, 38);
    saveMeal(handle, 'Feast', 9000, 200);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    const left = handle.repositories.profile.getGoal()!.calorieTarget - 600;
    fireEvent.press(await screen.findByRole('button', { name: `Paneer and rotis, 600 kcal, 38 g protein, leaves ${fmt(left)} kcal` }));
    expect(screen.queryByText('Feast')).toBeNull();
    await waitFor(() => expect(screen.getPathname()).toMatch(/^\/food\/template\//));
  });

  it('shows no suggestions without saved meals or on past days', async () => {
    const handle = onboardedDb();
    const { Wrapper, queryClient } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });
    await screen.findByLabelText('Water: 0 litres');
    expect(screen.queryByText('From your saved meals.', { exact: false })).toBeNull();

    saveMeal(handle, 'Dal rice', 450, 18);
    await queryClient.invalidateQueries();
    expect(await screen.findByText('Dal rice')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: /^Yesterday, / }));
    await waitFor(() => expect(screen.queryByText('Dal rice')).toBeNull());
  });

  it('shows the streak from two days on', async () => {
    const handle = onboardedDb();
    const today = todayLocal();
    logSeed(handle, 'idli', 2, 'piece', 'breakfast', shiftDate(today, -1));
    const { Wrapper, queryClient } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });
    await screen.findByLabelText('Water: 0 litres');
    expect(screen.queryByText(/logging streak/)).toBeNull();

    logSeed(handle, 'idli', 2, 'piece', 'breakfast', shiftDate(today, -2));
    await queryClient.invalidateQueries();
    expect(await screen.findByText('2-day logging streak')).toBeTruthy();
    expect(screen.getByLabelText('2-day logging streak. Log a meal to add today.')).toBeTruthy();
  });
});

describe('logging weight', () => {
  it('logs a weigh-in, shows the trend and re-suggests targets', async () => {
    const handle = onboardedDb();
    const before = handle.repositories.profile.getGoal()!.calorieTarget;
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/', wrapper: Wrapper });

    fireEvent.press((await screen.findAllByRole('button', { name: 'Log weight' }))[0]!);
    const input = await screen.findByLabelText('Weight');
    expect(input.props.value).toBe('80');
    expect(screen.getByText('Your suggested targets will update to match your new weight.')).toBeTruthy();
    fireEvent.changeText(input, '78');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByLabelText('Latest weight 78 kg')).toBeTruthy();
    expect(await screen.findByText('Down 2 kg over 7 days')).toBeTruthy();

    const after = handle.repositories.profile.getGoal()!.calorieTarget;
    expect(after).toBe(suggestPlan({ ...body, weightKg: 78, goalType: 'cut' }).calorieTarget);
    expect(after).toBeLessThan(before);
    expect(await screen.findByLabelText(`${fmt(after)} kilocalories left`)).toBeTruthy();
  });

  it('works in pounds and stores kilograms', async () => {
    const handle = onboardedDb();
    handle.repositories.settings.set('weightUnit', 'lb');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/weight/log', wrapper: Wrapper });

    const input = await screen.findByLabelText('Weight');
    expect(input.props.value).toBe('176.4');
    fireEvent.changeText(input, '170');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(handle.repositories.body.latest()!.weightKg).toBe(77.1));
  });

  it('rejects impossible weights', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/weight/log', wrapper: Wrapper });

    fireEvent.changeText(await screen.findByLabelText('Weight'), '5');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Weight must be between 20 and 400 kg')).toBeTruthy();
    expect(handle.repositories.body.recent()).toHaveLength(1);
  });
});
