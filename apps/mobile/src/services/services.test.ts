import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { createTestDatabase } from '@/test/render';
import { mockFetch, mockNet, resetNet } from '@/test/network-mocks';

import { analyzePhoto, estimateItem, gatewayUrl } from './ai/gateway';
import { lookupBarcode } from './barcode/lookup';

jest.mock('@/services/network/connectivity', () => require('@/test/network-mocks').connectivityMock);
jest.mock('@/services/ai/token', () => require('@/test/network-mocks').tokenMock);

const URL_ = 'https://gw.test';
const analysis = {
  items: [
    {
      name: 'Idli',
      portion: '3 pieces',
      grams: 120,
      confidence: 0.85,
      description: '',
      calories: 180,
      proteinG: 6,
      carbsG: 36,
      fatG: 1,
      fiberG: 2,
    },
  ],
  warnings: [],
  lowConfidence: false,
  noFoodDetected: false,
  notes: '',
};

beforeEach(() => {
  resetNet();
  process.env.EXPO_PUBLIC_AI_GATEWAY_URL = `${URL_}/`;
  delete process.env.EXPO_PUBLIC_AI_APP_TOKEN;
});

describe('AI gateway client', () => {
  it('always has a gateway address', () => {
    expect(gatewayUrl()).toBe(URL_);
    for (const bad of ['', 'not a url']) {
      process.env.EXPO_PUBLIC_AI_GATEWAY_URL = bad;
      expect(gatewayUrl()).toBe('https://api-thrumwell.vercel.app');
    }
  });

  it('posts the photo with the token and validates the reply', async () => {
    process.env.EXPO_PUBLIC_AI_APP_TOKEN = 'secret-token';
    const calls = mockFetch(() => ({ status: 200, body: { analysis, model: 'gemini-test' } }));
    const res = await analyzePhoto({ imageBase64: 'aGVsbG8=', hint: '  homemade ' });
    expect(res.analysis.items[0]!.name).toBe('Idli');
    expect(calls[0]!.url).toBe('https://gw.test/api/ai/photo');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      imageBase64: 'aGVsbG8=',
      mimeType: 'image/jpeg',
      hint: 'homemade',
    });
  });

  it('maps failures to user-facing kinds', async () => {
    mockNet.status = 'offline';
    await expect(analyzePhoto({ imageBase64: 'x' })).rejects.toMatchObject({ kind: 'offline' });
    mockNet.status = 'online';

    const cases: [number, unknown, string][] = [
      [401, { statusCode: 401, code: 'UNAUTHORIZED', message: 'x' }, 'unauthorized'],
      [429, { statusCode: 429, code: 'TOO_MANY_REQUESTS', message: 'x' }, 'rate_limited'],
      [422, { statusCode: 422, code: 'ANALYSIS_FAILED', message: 'Try a clearer photo.' }, 'failed'],
      [503, { statusCode: 503, code: 'AI_UNAVAILABLE', message: 'x' }, 'unavailable'],
    ];
    for (const [status, body, kind] of cases) {
      mockFetch(() => ({ status, body }));
      await expect(analyzePhoto({ imageBase64: 'x' })).rejects.toMatchObject({ kind });
    }
    mockFetch(() => ({ status: 422, body: { statusCode: 422, code: 'ANALYSIS_FAILED', message: 'Try a clearer photo.' } }));
    await expect(analyzePhoto({ imageBase64: 'x' })).rejects.toMatchObject({ message: 'Try a clearer photo.' });

    // A reply that doesn't match the contract is never shown.
    mockFetch(() => ({ status: 200, body: { analysis: { ...analysis, items: [{ name: 'x', calories: -5 }] }, model: 'm' } }));
    await expect(analyzePhoto({ imageBase64: 'x' })).rejects.toMatchObject({ kind: 'invalid_response' });
  });

  it('estimates an item', async () => {
    const estimate = { calories: 168, proteinG: 4, carbsG: 26, fatG: 5, fiberG: 1, confidence: 0.7, unknownFood: false };
    const calls = mockFetch(() => ({ status: 200, body: { estimate, model: 'm' } }));
    expect((await estimateItem({ name: ' Dosa ', grams: 80 })).estimate).toEqual(estimate);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ name: 'Dosa', grams: 80 });
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
  });
});

describe('barcode lookup', () => {
  const off = {
    status: 1,
    product: {
      product_name: 'Masala Noodles',
      brands: 'Maggi',
      serving_quantity: 70,
      nutriments: { 'energy-kcal_100g': 427, proteins_100g: 8.9, carbohydrates_100g: 61.7, fat_100g: 15.8, fiber_100g: 2 },
    },
  };

  it('fetches from Open Food Facts once, then serves from the cache (even offline)', async () => {
    const { products } = createTestDatabase().repositories;
    const calls = mockFetch(() => ({ status: 200, body: off }));
    const first = await lookupBarcode('8901058851298', products);
    expect(first).toMatchObject({ status: 'found', fromCache: false, product: { name: 'Masala Noodles', kcalPer100g: 427 } });
    expect(calls[0]!.url).toContain('/api/v2/product/8901058851298.json');
    expect((calls[0]!.init.headers as Record<string, string>)['User-Agent']).toMatch(/^Thrumwell\//);

    mockNet.status = 'offline';
    expect(await lookupBarcode('8901058851298', products)).toMatchObject({ status: 'found', fromCache: true });
    expect(calls).toHaveLength(1);
  });

  it('reports invalid, not found, missing nutrition, offline and outages', async () => {
    const { products } = createTestDatabase().repositories;
    expect(await lookupBarcode('12345', products)).toEqual({ status: 'invalid' });
    mockFetch(() => ({ status: 404, body: { status: 0 } }));
    expect(await lookupBarcode('96385074', products)).toEqual({ status: 'not_found' });
    mockFetch(() => ({ status: 200, body: { status: 1, product: { nutriments: {} } } }));
    expect(await lookupBarcode('96385074', products)).toEqual({ status: 'no_nutrition' });
    mockFetch(() => ({ status: 500 }));
    expect(await lookupBarcode('96385074', products)).toEqual({ status: 'unavailable' });
    mockNet.status = 'offline';
    expect(await lookupBarcode('96385074', products)).toEqual({ status: 'offline' });
  });
});
