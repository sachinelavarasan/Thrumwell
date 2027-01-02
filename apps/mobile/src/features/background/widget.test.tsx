import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { itemFromFood, seedFoodId } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { render, waitFor } from '@testing-library/react-native';

import { shiftDate, todayLocal } from '@/features/food/format';
import { useLogItems } from '@/features/food/queries';
import { createTestDatabase, createWrapper } from '@/test/render';

import { useWidgetSync, WIDGET_DAYS, widgetSnapshot } from './widget';

const mockSave = jest.fn<(s: unknown) => void>();
jest.mock('@/services/today-widget', () => ({ saveWidget: (s: unknown) => mockSave(s) }));

const today = todayLocal();
const goal = { calorieTarget: 1800.4, proteinTargetG: 120 };
const eaten = { calories: 499.6, proteinG: 20.2 };

beforeEach(() => {
  mockSave.mockClear();
});

describe('widget snapshot', () => {
  it('holds today and the targets of the coming days', () => {
    const rest = { calorieTarget: 1600, proteinTargetG: 120 };
    const s = widgetSnapshot({ today, locked: false, eaten, goals: (d) => ({ goal: d === today ? goal : rest, kind: null }) as never });
    expect(s).toMatchObject({ state: 'ready', date: today, calories: 500, proteinG: 20 });
    if (s.state !== 'ready') throw new Error();
    expect(Object.keys(s.targets)).toHaveLength(WIDGET_DAYS);
    expect(s.targets[today]).toEqual([1800, 120]);
    expect(s.targets[shiftDate(today, 1)]).toEqual([1600, 120]);
  });

  it('gives away nothing for a profile with a PIN', () => {
    expect(widgetSnapshot({ today, locked: true, eaten, goals: () => ({ goal, kind: null }) as never })).toEqual({ state: 'locked' });
  });

  it('follows the diary', async () => {
    const h = createTestDatabase();
    const body = { sex: 'male' as const, birthYear: 1995, heightCm: 180, activityLevel: 'moderate' as const };
    const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'cut' });
    h.repositories.profile.completeOnboarding({
      profile: { name: 'Ravi', ...body },
      goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
      weightKg: 80,
    });
    let log!: ReturnType<typeof useLogItems>;
    function Probe() {
      useWidgetSync();
      log = useLogItems();
      return null;
    }
    render(<Probe />, { wrapper: createWrapper(h).Wrapper });
    await waitFor(() => expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'ready', calories: 0 })));
    const item = itemFromFood(h.repositories.foods.get(seedFoodId('idli'))!, 3, 'piece');
    log.mutate({ localDate: today, mealType: 'breakfast', items: [item], source: 'manual', templateIds: [] });
    await waitFor(() => expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ calories: Math.round(item.calories) })));
    expect(JSON.stringify(mockSave.mock.calls)).not.toContain('Ravi');
  });
});
