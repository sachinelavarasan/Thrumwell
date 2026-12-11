import { describe, expect, it } from '@jest/globals';
import { bodyweightEntries } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Text } from 'react-native';

import ProfileTab from '@/app/(tabs)/profile';
import OnboardingLayout from '@/app/onboarding/_layout';
import BodyStep from '@/app/onboarding/body';
import GoalStep from '@/app/onboarding/goal';
import WelcomeScreen from '@/app/onboarding/index';
import TargetsStep from '@/app/onboarding/targets';
import EditGoalScreen from '@/app/settings/goals';

import { createTestDatabase, createWrapper } from './render';

const Today = () => <Text>Today screen</Text>;

const routes = {
  'onboarding/_layout': OnboardingLayout,
  'onboarding/index': WelcomeScreen,
  'onboarding/body': BodyStep,
  'onboarding/goal': GoalStep,
  'onboarding/targets': TargetsStep,
  '(tabs)/index': Today,
  '(tabs)/profile': ProfileTab,
  'settings/goals': EditGoalScreen,
};

const value = (label: string) => screen.getByLabelText(label).props.value as string;

/** Male, 30 y, 180 cm, 80 kg, moderate, cut — the nutrition-core fixture. */
const fixturePlan = () =>
  suggestPlan({
    sex: 'male',
    birthYear: new Date().getFullYear() - 30,
    heightCm: 180,
    weightKg: 80,
    activityLevel: 'moderate',
    goalType: 'cut',
  });

function seedOnboarded(handle = createTestDatabase()) {
  const plan = fixturePlan();
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', sex: 'male', birthYear: new Date().getFullYear() - 30, heightCm: 180, activityLevel: 'moderate' },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
    weightKg: 80,
  });
  return handle;
}

describe('onboarding', () => {
  it('walks welcome → body → goal → targets and saves everything locally', async () => {
    const { Wrapper, handle } = createWrapper();
    renderRouter(routes, { initialUrl: '/onboarding', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Get started' }));

    // Step 1 — about you
    fireEvent.changeText(await screen.findByLabelText('Name (optional)'), 'Ravi');
    fireEvent.press(screen.getByRole('radio', { name: 'Male' }));
    fireEvent.changeText(screen.getByLabelText('Age'), '30');
    fireEvent.changeText(screen.getByLabelText('Height'), '180');
    fireEvent.changeText(screen.getByLabelText('Current weight'), '80');
    fireEvent.press(screen.getByRole('radio', { name: /Moderately active/ }));
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

    // Step 2 — goal (a target above current weight is rejected for a cut)
    fireEvent.press(await screen.findByRole('radio', { name: /Lose weight/ }));
    fireEvent.changeText(screen.getByLabelText('Target weight (optional)'), '85');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('To lose weight, set a target below your current weight')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Target weight (optional)'), '74');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

    // Step 3 — targets are pre-filled from nutrition-core
    const plan = fixturePlan();
    await screen.findByText('Targets per day');
    expect(value('Calories')).toBe(String(plan.calorieTarget));
    expect(value('Fiber')).toBe(String(plan.fiberTargetG));
    expect(screen.getByText('Suggested')).toBeTruthy();

    // Editing makes them custom; "Use suggested" restores them.
    fireEvent.changeText(screen.getByLabelText('Fiber'), '40');
    expect(await screen.findByText('Custom')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Use suggested targets' }));
    expect(await screen.findByText('Suggested')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Start tracking' }));
    expect(await screen.findByText('Today screen')).toBeTruthy();

    const { profile } = handle.repositories;
    expect(profile.get()).toMatchObject({ name: 'Ravi', sex: 'male', heightCm: 180, activityLevel: 'moderate' });
    expect(profile.getGoal()).toMatchObject({
      goalType: 'cut',
      startWeightKg: 80,
      targetWeightKg: 74,
      calorieTarget: plan.calorieTarget,
      fiberTargetG: plan.fiberTargetG,
      targetsSource: 'suggested',
      bmrKcal: plan.bmrKcal,
      tdeeKcal: plan.tdeeKcal,
    });
    expect(handle.db.select().from(bodyweightEntries).all()).toHaveLength(1);
  });

  it('stores pounds and inches as metric', async () => {
    const handle = createTestDatabase();
    handle.repositories.settings.set('weightUnit', 'lb');
    handle.repositories.settings.set('heightUnit', 'in');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/onboarding/body', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('radio', { name: 'Male' }));
    fireEvent.changeText(screen.getByLabelText('Age'), '30');
    fireEvent.changeText(screen.getByLabelText('Height'), '70.9');
    fireEvent.changeText(screen.getByLabelText('Current weight'), '176.4');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('Your goal');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Start tracking' }));
    await screen.findByText('Today screen');

    expect(handle.repositories.profile.get()!.heightCm).toBe(180.1);
    expect(handle.repositories.profile.getGoal()!.startWeightKg).toBe(80);
  });
});

describe('editing goal & targets', () => {
  it('suggested targets follow a goal change; edited targets save as custom', async () => {
    const handle = seedOnboarded();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/goals', wrapper: Wrapper });

    const maintain = suggestPlan({
      sex: 'male',
      birthYear: new Date().getFullYear() - 30,
      heightCm: 180,
      weightKg: 80,
      activityLevel: 'moderate',
      goalType: 'maintain',
    });

    fireEvent.press(await screen.findByRole('radio', { name: /Maintain weight/ }));
    await waitFor(() => expect(value('Calories')).toBe(String(maintain.calorieTarget)));

    fireEvent.changeText(screen.getByLabelText('Calories'), '2500');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(handle.repositories.profile.getGoal()).toMatchObject({
        goalType: 'maintain',
        targetWeightKg: null,
        calorieTarget: 2500,
        targetsSource: 'custom',
      }),
    );
  });
});

describe('profile tab', () => {
  it('shows your details and targets, with no theme picker (dark only)', async () => {
    const handle = seedOnboarded();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/profile', wrapper: Wrapper });

    expect(await screen.findByText('Ravi')).toBeTruthy();
    expect(screen.getByText('Male · 30 years · 180 cm · 80 kg')).toBeTruthy();
    expect(screen.getByText(`${fixturePlan().calorieTarget.toLocaleString()} kcal a day`)).toBeTruthy();

    expect(screen.queryByLabelText('Theme')).toBeNull();
  });
});
