import { describe, expect, it } from '@jest/globals';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { State, type PanGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import FoodTab from '@/app/(tabs)/food';
import MonthReport from '@/app/reports/month';
import WeekReport from '@/app/reports/week';
import WeightLog from '@/app/weight/log';
import { longDateLabel } from '@/features/calendar/dates';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { weekLabel } from '@/features/progress/format';
import { monthLabel, monthOf, shiftMonth } from '@/features/workouts/format';
import { weekStartOf } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';

import { createTestDatabase, createWrapper } from './render';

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

const today = todayLocal();
const button = (name: string | RegExp) => screen.getByRole('button', { name });

function open(url: string) {
  const { Wrapper } = createWrapper(onboardedDb());
  renderRouter(
    { '(tabs)/food': FoodTab, 'reports/week': WeekReport, 'reports/month': MonthReport, 'weight/log': WeightLog },
    { initialUrl: url, wrapper: Wrapper },
  );
}

describe('calendar', () => {
  it('jumps to a day in an earlier month, then back to today', async () => {
    open('/food');
    fireEvent.press(await screen.findByRole('button', { name: longDateLabel(today, today) }));
    expect(screen.getByRole('header', { name: 'Choose a day' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull();

    fireEvent.press(button('Previous month'));
    const target = `${shiftMonth(monthOf(today), -1)}-10`;
    fireEvent.press(button(dateLabel(target, today)));
    expect(await screen.findByRole('button', { name: longDateLabel(target, today) })).toBeTruthy();
    expect(screen.queryByText('Choose a day')).toBeNull();

    fireEvent.press(button('Today'));
    expect(await screen.findByRole('button', { name: longDateLabel(today, today) })).toBeTruthy();
  });

  it('turns the week with a swipe and stops at today', async () => {
    open('/food');
    await screen.findByRole('button', { name: longDateLabel(today, today) });
    const swipe = (translationX: number) =>
      fireGestureHandler<PanGesture>(getByGestureTestId('week-swipe') as PanGesture, [
        { state: State.BEGAN },
        { state: State.ACTIVE, translationX: translationX / 2 },
        { translationX },
        { state: State.END, translationX },
      ]);
    swipe(-120);
    expect(button(longDateLabel(today, today))).toBeTruthy();
    swipe(120);
    expect(await screen.findByRole('button', { name: longDateLabel(shiftDate(today, -7), today) })).toBeTruthy();
  });

  it('picks a week by any day in it', async () => {
    open('/reports/week');
    // The calendar opens on the month the week starts in, which may not be today's.
    const thisWeek = weekStartOf(today, 1);
    fireEvent.press(await screen.findByRole('button', { name: weekLabel(thisWeek) }));
    fireEvent.press(button('Previous month'));
    const target = `${shiftMonth(monthOf(thisWeek), -1)}-10`;
    fireEvent.press(button(dateLabel(target, today)));
    expect(await screen.findByRole('button', { name: weekLabel(weekStartOf(target, 1)) })).toBeTruthy();
  });

  it('picks a month in an earlier year', async () => {
    open('/reports/month');
    fireEvent.press(await screen.findByRole('button', { name: monthLabel(monthOf(today)) }));
    fireEvent.press(button('Previous year'));
    const target = `${Number(today.slice(0, 4)) - 1}-03`;
    fireEvent.press(button(monthLabel(target)));
    expect(await screen.findByRole('button', { name: monthLabel(target) })).toBeTruthy();
  });

  it('does not offer future days', async () => {
    open('/weight/log');
    fireEvent.press(await screen.findByRole('button', { name: 'Today' }));
    await waitFor(() => expect(screen.getByRole('header', { name: 'Choose a day' })).toBeTruthy());
    const tomorrow = shiftDate(today, 1);
    if (monthOf(tomorrow) === monthOf(today)) expect(button('Tomorrow').props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.queryByRole('button', { name: 'Next month' })).toBeNull();
  });
});
