import { describe, expect, it, jest } from '@jest/globals';
import { itemFromFood, seedFoodId } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { PRIVACY_POLICY } from '@thrumwell/shared';
import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import type { ReactTestInstance } from 'react-test-renderer';

import ActivityTab from '@/app/(tabs)/activity';
import FoodTab from '@/app/(tabs)/food';
import TodayTab from '@/app/(tabs)/index';
import ProfileTab from '@/app/(tabs)/profile';
import ProgressTab from '@/app/(tabs)/progress';
import PrivacyScreen from '@/app/about/privacy';
import FoodDetailScreen from '@/app/food/[foodId]';
import EditLogItemScreen from '@/app/food/item/[itemId]';
import DataScreen from '@/app/settings/data';
import UnitsScreen from '@/app/settings/units';
import { AppErrorScreen } from '@/components/layout/app-error';
import { todayLocal } from '@/features/food/format';

import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/index': TodayTab,
  '(tabs)/food': FoodTab,
  '(tabs)/activity': ActivityTab,
  '(tabs)/progress': ProgressTab,
  '(tabs)/profile': ProfileTab,
  'food/[foodId]': FoodDetailScreen,
  'food/item/[itemId]': EditLogItemScreen,
  'settings/data': DataScreen,
  'settings/units': UnitsScreen,
  'about/privacy': PrivacyScreen,
};

function onboardedDb() {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const body = { sex: 'female' as const, birthYear, heightCm: 165, activityLevel: 'light' as const };
  const plan = suggestPlan({ ...body, weightKg: 62, goalType: 'maintain' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Meena', ...body },
    goal: { goalType: 'maintain', startWeightKg: 62, targetWeightKg: 62, ...plan, targetsSource: 'suggested' },
    weightKg: 62,
  });
  return handle;
}

const hiddenFromReaders = (n: ReactTestInstance) =>
  n.props.accessibilityElementsHidden === true || n.props.importantForAccessibility === 'no-hide-descendants';

/** What a screen reader announces for an element: its label, else its readable text. */
function accessibleName(el: ReactTestInstance): string {
  const label = el.props.accessibilityLabel ?? el.props['aria-label'];
  if (typeof label === 'string' && label.trim()) return label.trim();
  const parts: string[] = [];
  const walk = (node: ReactTestInstance | string) => {
    if (typeof node === 'string') parts.push(node);
    else if (!hiddenFromReaders(node)) node.children.forEach(walk);
  };
  walk(el);
  return parts.join('').trim();
}

describe('accessibility', () => {
  // [url, a button that only appears once the screen's data has loaded, minimum buttons]
  it.each([
    ['/', /Log food for breakfast/i, 8],
    ['/food', /Add food to breakfast/i, 8],
    ['/activity', /^Log strength$/, 4],
    ['/progress', /Weight history/, 5],
    ['/profile', /Your details/, 9],
    ['/settings/data', /Erase all data/, 4],
  ] as [string, RegExp, number][])('every button on %s has a spoken name', async (url, ready, min) => {
    const handle = onboardedDb();
    const food = handle.repositories.foods.get(seedFoodId('idli'))!;
    handle.repositories.diary.addEntry({
      localDate: todayLocal(),
      eatenAt: Date.now(),
      mealType: 'breakfast',
      source: 'manual',
      items: [itemFromFood(food, 2, 'piece')],
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: url, wrapper: Wrapper });

    await screen.findByRole('button', { name: ready });
    await waitFor(() => expect(screen.queryAllByRole('progressbar')).toHaveLength(0));
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(min);
    const names: string[] = buttons.map(accessibleName);
    expect(names.filter((n) => n === '')).toEqual([]);
    // Icon-font glyphs (Unicode private use area) must never be read out.
    expect(names.filter((n) => /[\uE000-\uF8FF]|[\u{F0000}-\u{FFFFD}]/u.test(n))).toEqual([]);
  });
});

describe('food amounts in ounces', () => {
  it('switches the preference from Profile → Units & calendar', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/profile', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: /Units & calendar/ }));
    fireEvent.press(await screen.findByRole('radio', { name: 'ounces' }));
    await waitFor(() => expect(handle.repositories.settings.get('foodUnit')).toBe('oz'));
  });

  it('logs a food in ounces and stores grams', async () => {
    const handle = onboardedDb();
    handle.repositories.settings.set('foodUnit', 'oz');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/food/${encodeURIComponent(seedFoodId('idli'))}?meal=breakfast`, wrapper: Wrapper });

    // 2 pieces (80 g) → 2.82 oz when switching unit.
    fireEvent.changeText(await screen.findByLabelText('Amount'), '2');
    fireEvent.press(screen.getByRole('radio', { name: 'ounces' }));
    expect(screen.getByLabelText('Amount').props.value).toBe('2.82');

    fireEvent.changeText(screen.getByLabelText('Amount'), '4');
    const expected = itemFromFood(handle.repositories.foods.get(seedFoodId('idli'))!, 4, 'oz');
    expect(await screen.findByLabelText(`${expected.calories} kilocalories`)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add to breakfast' }));

    await waitFor(() => {
      const items = handle.repositories.diary.day(todayLocal()).meals.flatMap((m) => m.logs.flatMap((l) => l.items));
      expect(items).toEqual([expect.objectContaining({ quantity: 4, unit: 'oz', grams: 113.4, calories: expected.calories })]);
    });
  });

  it('shows serving weights in ounces in the diary', async () => {
    const handle = onboardedDb();
    handle.repositories.settings.set('foodUnit', 'oz');
    const food = handle.repositories.foods.get(seedFoodId('idli'))!;
    handle.repositories.diary.addEntry({
      localDate: todayLocal(),
      eatenAt: Date.now(),
      mealType: 'breakfast',
      source: 'manual',
      items: [itemFromFood(food, 3, 'piece')],
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food', wrapper: Wrapper });

    // 3 pieces = 120 g = 4.2 oz.
    expect(await screen.findByText('3 pieces · 4.2 oz')).toBeTruthy();
  });
});

describe('about', () => {
  it('opens the privacy policy from Profile', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/profile', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: /Privacy policy/ }));
    expect(await screen.findByRole('header', { name: 'Health Connect (optional)' })).toBeTruthy();
    for (const section of PRIVACY_POLICY.sections) expect(screen.getByText(section.title)).toBeTruthy();
  });
});

describe('error screen', () => {
  it('reassures, shows the error in development, and retries', () => {
    const retry = jest.fn(async () => {});
    const { Wrapper } = createWrapper();
    render(<AppErrorScreen error={new Error('boom')} retry={retry} />, { wrapper: Wrapper });

    expect(screen.getByRole('header', { name: 'Something went wrong' })).toBeTruthy();
    expect(screen.getByText(/Your data is safe on this device/)).toBeTruthy();
    expect(screen.getByText('boom')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('Health Connect privacy link', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { patch } = require('../../plugins/with-health-connect-rationale') as { patch: (src: string) => string };
  const MAIN = `class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

  it('routes the rationale intents to the privacy screen, once', () => {
    const out = patch(MAIN);
    expect(out).toContain('routeHealthConnectRationale(intent)\n    super.onCreate(null)');
    expect(out).toContain('"androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"');
    expect(out).toContain('"android.intent.action.VIEW_PERMISSION_USAGE"');
    expect(out).toContain('thrumwell://about/privacy');
    expect(out).toContain('override fun onNewIntent');
    expect(patch(out)).toBe(out);
  });

  it('refuses to guess when MainActivity already handles new intents', () => {
    expect(() => patch(MAIN.replace('}\n}', '}\n  override fun onNewIntent(intent: Intent) {}\n}'))).toThrow(/merge by hand/);
  });
});
