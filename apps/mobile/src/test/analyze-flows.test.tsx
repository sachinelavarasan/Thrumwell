import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { seedFoodId } from '@thrumwell/db';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import FoodTab from '@/app/(tabs)/food';
import ScanFoodScreen from '@/app/analyze/index';
import BarcodeScreen from '@/app/analyze/barcode';
import ReviewScreen from '@/app/analyze/review/[analysisId]';
import AddFoodScreen from '@/app/food/add';
import ProductScreen from '@/app/food/product/[productId]';
import EditProductScreen from '@/app/food/product/edit';
import { todayLocal } from '@/features/food/format';

import { mockFetch, mockNet, resetNet } from './network-mocks';
import { createTestDatabase, createWrapper } from './render';

jest.mock('@/services/network/connectivity', () => require('@/test/network-mocks').connectivityMock);
jest.mock('@/services/ai/token', () => require('@/test/network-mocks').tokenMock);
jest.mock('@/lib/image', () => ({
  pickPhoto: async () => ({ status: 'picked', photo: { uri: 'file:///cache/raw.jpg', width: 3000, height: 4000 } }),
  preparePhoto: async () => ({ uri: 'file:///cache/small.jpg', base64: 'aGVsbG8=', width: 768, height: 1024 }),
  keepPhoto: async () => 'file:///docs/meal-photos/kept.jpg',
  deletePhoto: () => {},
}));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false, canAskAgain: true }, async () => ({ granted: false })],
}));

const routes = {
  '(tabs)/food': FoodTab,
  'food/add': AddFoodScreen,
  'analyze/index': ScanFoodScreen,
  'analyze/barcode': BarcodeScreen,
  'analyze/review/[analysisId]': ReviewScreen,
  'food/product/[productId]': ProductScreen,
  'food/product/edit': EditProductScreen,
};

const GATEWAY = 'https://gw.test';

function onboardedDb({ gateway = true } = {}) {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const body = { sex: 'male' as const, birthYear, heightCm: 180, activityLevel: 'moderate' as const };
  const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'cut' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', ...body },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
    weightKg: 80,
  });
  if (gateway) handle.repositories.settings.set('aiGatewayUrl', GATEWAY);
  return handle;
}

const item = (over: Record<string, unknown>) => ({
  name: 'Idli',
  portion: '3 pieces',
  grams: 120,
  confidence: 0.85,
  description: 'Steamed rice cakes',
  calories: 180,
  proteinG: 6,
  carbsG: 36,
  fatG: 1,
  fiberG: 2,
  ...over,
});
const analysis = {
  items: [
    item({}),
    item({
      name: 'Mystery gravy',
      portion: '1 bowl',
      grams: 150,
      confidence: 0.4,
      calories: 210,
      proteinG: 4,
      carbsG: 12,
      fatG: 16,
      fiberG: 2,
    }),
  ],
  warnings: ['Oil and ghee are hard to see; calories may be higher.'],
  lowConfidence: true,
  noFoodDetected: false,
  notes: '',
};

type Handle = ReturnType<typeof createTestDatabase>;
const recordAnalysis = (handle: Handle, a: unknown = analysis) =>
  handle.repositories.aiHistory.record({
    kind: 'photo',
    status: 'ok',
    model: 'gemini-test',
    response: { analysis: a, model: 'gemini-test' },
    photoPath: 'file:///p.jpg',
  });

const meal = (handle: Handle, mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack') =>
  handle.repositories.diary.day(todayLocal()).meals.find((m) => m.mealType === mealType)!;

beforeEach(() => {
  resetNet();
  mockFetch(() => 'network-error');
});

describe('photo analysis', () => {
  it('picks a photo, analyses it online and opens the review', async () => {
    const handle = onboardedDb();
    const calls = mockFetch(() => ({ status: 200, body: { analysis, model: 'gemini-test' } }));
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/analyze?meal=lunch', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Gallery' }));
    fireEvent.changeText(await screen.findByLabelText('Note for the AI (optional)'), 'homemade');
    fireEvent.press(screen.getByRole('button', { name: 'Analyze' }));

    expect(await screen.findByText('These estimates are uncertain')).toBeTruthy();
    expect(calls[0]!.url).toBe(`${GATEWAY}/api/ai/photo`);
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ imageBase64: 'aGVsbG8=', hint: 'homemade' });
    const [row] = handle.repositories.aiHistory.recent();
    expect(row).toMatchObject({
      kind: 'photo',
      status: 'ok',
      hintText: 'homemade',
      photoPath: 'file:///docs/meal-photos/kept.jpg',
    });
    // Nothing is logged until the user confirms.
    expect(handle.repositories.diary.day(todayLocal()).itemCount).toBe(0);
  });

  it('offline: explains that the internet is required and keeps Analyze disabled', async () => {
    mockNet.status = 'offline';
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/analyze', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Gallery' }));
    expect(await screen.findByText('Internet connection required')).toBeTruthy();
    expect(screen.getByText(/You can continue logging food manually while offline/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Analyze' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('without a gateway: says how to set it up', async () => {
    const { Wrapper } = createWrapper(onboardedDb({ gateway: false }));
    renderRouter(routes, { initialUrl: '/analyze', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Gallery' }));
    expect(await screen.findByText("Photo analysis isn't set up")).toBeTruthy();
  });

  it('shows gateway errors and records them', async () => {
    const handle = onboardedDb();
    mockFetch(() => ({ status: 429, body: { statusCode: 429, code: 'TOO_MANY_REQUESTS', message: 'x' } }));
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/analyze', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Gallery' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Analyze' }));
    expect(await screen.findByText(/Too many AI requests/)).toBeTruthy();
    expect(handle.repositories.aiHistory.recent()[0]).toMatchObject({ status: 'error', error: 'rate_limited' });
  });
});

describe('review', () => {
  it('uses the food list where possible, lets you edit, and saves only on confirm', async () => {
    const handle = onboardedDb();
    const id = recordAnalysis(handle);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/analyze/review/${id}?meal=lunch`, wrapper: Wrapper });

    expect(await screen.findByText('These estimates are uncertain')).toBeTruthy();
    expect(screen.getByText('• Oil and ghee are hard to see; calories may be higher.')).toBeTruthy();
    expect(screen.getByText('Food list: Idli')).toBeTruthy();
    expect(screen.getByText('AI estimate · 40% confident · uncertain')).toBeTruthy();

    // Edit grams of the AI item: 150 g → 75 g halves its calories.
    fireEvent.changeText(screen.getByLabelText('Grams of food 2'), '75');
    expect(await screen.findByLabelText('Mystery gravy: 105 kilocalories')).toBeTruthy();

    // Add a food that isn't in the list → needs nutrition → blocks saving.
    fireEvent.changeText(screen.getByLabelText('New food'), 'Paati laddu');
    fireEvent.changeText(screen.getByLabelText('New food grams'), '40');
    fireEvent.press(screen.getByRole('button', { name: 'Add food' }));
    expect(await screen.findByText('No nutrition yet — not in the food list.')).toBeTruthy();
    expect(screen.getByText(/“Paati laddu” has no nutrition yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to lunch' }).props.accessibilityState).toMatchObject({ disabled: true });

    fireEvent.press(screen.getByRole('button', { name: 'Remove Paati laddu' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Save to lunch' }));

    await waitFor(() => expect(meal(handle, 'lunch').logs).toHaveLength(1));
    const log = meal(handle, 'lunch').logs[0]!;
    expect(log).toMatchObject({ source: 'ai', aiAnalysisId: id, photoPath: 'file:///p.jpg' });
    expect(log.items.map((i) => [i.name, i.foodItemId, i.grams, i.confidence])).toEqual([
      ['Idli', seedFoodId('idli'), 120, null],
      ['Mystery gravy', null, 75, 0.4],
    ]);
    expect(log.items[1]!.calories).toBe(105);
  });

  it('estimates a missing item with AI', async () => {
    const handle = onboardedDb();
    const id = recordAnalysis(handle, { ...analysis, items: [item({})], lowConfidence: false, warnings: [] });
    const calls = mockFetch(() => ({
      status: 200,
      body: {
        estimate: { calories: 180, proteinG: 4, carbsG: 22, fatG: 8, fiberG: 1, confidence: 0.6, unknownFood: false },
        model: 'm',
      },
    }));
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/analyze/review/${id}`, wrapper: Wrapper });

    expect(await screen.findByText('AI estimates — please check')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('New food'), 'Paati laddu');
    fireEvent.changeText(screen.getByLabelText('New food grams'), '40');
    fireEvent.press(screen.getByRole('button', { name: 'Add food' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Estimate with AI' }));

    expect(await screen.findByLabelText('Paati laddu: 180 kilocalories')).toBeTruthy();
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ name: 'Paati laddu', grams: 40 });
  });

  it('says so when no food was found', async () => {
    const handle = onboardedDb();
    const id = recordAnalysis(handle, { items: [], warnings: [], lowConfidence: false, noFoodDetected: true, notes: '' });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/analyze/review/${id}`, wrapper: Wrapper });
    expect(await screen.findByText('No food found in this photo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log manually' })).toBeTruthy();
  });
});

describe('barcode', () => {
  const off = {
    status: 1,
    product: {
      product_name: 'Masala Noodles',
      brands: 'Maggi',
      serving_quantity: 70,
      nutriments: { 'energy-kcal_100g': 427, proteins_100g: 8.9, carbohydrates_100g: 61.7, fat_100g: 15.8, fiber_100g: 2 },
    },
  };

  it('looks up a product by number, caches it and logs a serving', async () => {
    const handle = onboardedDb();
    mockFetch(() => ({ status: 200, body: off }));
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/analyze/barcode?meal=snack', wrapper: Wrapper });

    expect(await screen.findByText(/Thrumwell needs the camera to read barcodes/)).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Barcode number'), '8901058851298');
    fireEvent.press(screen.getByRole('button', { name: 'Look up' }));

    expect(await screen.findByText('Maggi')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByLabelText('299 kilocalories')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add to favorites' }));
    fireEvent.press(screen.getByRole('button', { name: 'Add to snacks' }));

    await waitFor(() => expect(meal(handle, 'snack').logs).toHaveLength(1));
    expect(meal(handle, 'snack').logs[0]).toMatchObject({ source: 'barcode' });
    expect(meal(handle, 'snack').totals.calories).toBe(299);
    const cached = handle.repositories.products.byBarcode('8901058851298')!;
    expect(handle.repositories.products.isFavorite(cached.id)).toBe(true);
  });

  it('offline and not cached: offers to add the product by hand', async () => {
    mockNet.status = 'offline';
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/analyze/barcode', wrapper: Wrapper });

    fireEvent.changeText(await screen.findByLabelText('Barcode number'), '96385074');
    fireEvent.press(screen.getByRole('button', { name: 'Look up' }));
    expect(await screen.findByText('Internet connection required')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add product manually' }));

    expect((await screen.findByLabelText('Barcode')).props.value).toBe('96385074');
    fireEvent.changeText(screen.getByLabelText('Product name'), 'Glucose biscuits');
    fireEvent.changeText(screen.getByLabelText('Serving size (optional)'), '25');
    fireEvent.changeText(screen.getByLabelText('Calories'), '450');
    fireEvent.changeText(screen.getByLabelText('Carbs'), '75');
    fireEvent.press(screen.getByRole('button', { name: 'Save product' }));

    expect(await screen.findByText('User-entered')).toBeTruthy();
    expect(handle.repositories.products.byBarcode('96385074')).toMatchObject({
      name: 'Glucose biscuits',
      source: 'user',
      servingGrams: 25,
    });
  });

  it('rejects mistyped barcodes before any lookup', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/analyze/barcode', wrapper: Wrapper });
    fireEvent.changeText(await screen.findByLabelText('Barcode number'), '8901058851299');
    expect(await screen.findByText('That barcode number isn’t valid — check the digits')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Look up' }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('shows scanned products on the add screen', async () => {
    const handle = onboardedDb();
    handle.repositories.products.saveLookup({
      barcode: '8901058851298',
      name: 'Masala Noodles',
      brand: 'Maggi',
      servingGrams: 70,
      kcalPer100g: 427,
      proteinPer100g: 8.9,
      carbsPer100g: 61.7,
      fatPer100g: 15.8,
      fiberPer100g: 2,
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/food/add', wrapper: Wrapper });
    expect(await screen.findByText('Products')).toBeTruthy();
    fireEvent.press(screen.getByText('Masala Noodles'));
    expect(await screen.findByText('Barcode 8901058851298')).toBeTruthy();
  });
});
