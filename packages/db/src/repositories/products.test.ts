import { describe, expect, it } from 'vitest';
import { openMigratedDb } from '../test/memory-db.js';
import { createRepositories } from './index.js';
import { itemFromProduct, type ProductInput } from './products.js';

const noodles: ProductInput = {
  barcode: '8901058851298',
  name: 'Masala Noodles',
  brand: 'Maggi',
  servingGrams: 70,
  kcalPer100g: 427,
  proteinPer100g: 8.94,
  carbsPer100g: 61.7,
  fatPer100g: 15.8,
  fiberPer100g: 2,
  imageUrl: 'https://images.openfoodfacts.org/x.jpg',
};

const setup = () => createRepositories(openMigratedDb().db);

describe('product cache', () => {
  it('caches a lookup and finds it again by barcode', () => {
    const { products } = setup();
    const saved = products.saveLookup(noodles, 1000);
    expect(saved).toMatchObject({ barcode: '8901058851298', proteinPer100g: 8.9, source: 'off', fetchedAt: 1000 });
    expect(products.byBarcode(' 8901058851298 ')!.id).toBe(saved.id);
    expect(products.byBarcode('0000000000000')).toBeNull();
  });

  it('refreshes a cached lookup but never overwrites user edits', () => {
    const { products } = setup();
    const first = products.saveLookup(noodles, 1000);
    expect(products.saveLookup({ ...noodles, kcalPer100g: 430 }, 2000)).toMatchObject({ id: first.id, kcalPer100g: 430 });

    products.saveManual({ ...noodles, kcalPer100g: 400, name: 'Maggi masala' }, 3000);
    const again = products.saveLookup({ ...noodles, kcalPer100g: 999 }, 4000);
    expect(again).toMatchObject({ id: first.id, kcalPer100g: 400, name: 'Maggi masala', source: 'user', fetchedAt: 4000 });
  });

  it('adds a product by hand when not found online', () => {
    const { products } = setup();
    const p = products.saveManual({ ...noodles, barcode: '96385074', imageUrl: undefined, servingGrams: 0 });
    expect(p).toMatchObject({ source: 'user', servingGrams: null, imageUrl: null });
  });

  it('builds log items in grams or servings, labelled verified or user', () => {
    const { products } = setup();
    const p = products.saveLookup(noodles);
    const one = itemFromProduct(p, 1, 'serving');
    expect(one).toMatchObject({ productId: p.id, name: 'Masala Noodles (Maggi)', grams: 70, calories: 299, verification: 'verified' });
    expect(itemFromProduct(p, 50, 'g')).toMatchObject({ grams: 50, calories: 214 });
    const edited = products.saveManual({ ...noodles, brand: null });
    expect(itemFromProduct(edited, 1, 'serving')).toMatchObject({ name: 'Masala Noodles', verification: 'user' });
  });

  it('logs products, lists recents and favourites', () => {
    const { products, diary } = setup();
    const a = products.saveLookup(noodles, 1000);
    const b = products.saveLookup({ ...noodles, barcode: '96385074', name: 'Biscuits' }, 2000);
    diary.addEntry({ localDate: '2026-12-11', eatenAt: 5000, mealType: 'snack', source: 'barcode', items: [itemFromProduct(a, 1, 'serving')] });
    expect(products.recent().map((p) => p.name)).toEqual(['Masala Noodles', 'Biscuits']);
    expect(diary.day('2026-12-11').meals[3]!.logs[0]!.items[0]!.productId).toBe(a.id);

    products.setFavorite(b.id, true);
    products.setFavorite(b.id, true);
    expect(products.isFavorite(b.id)).toBe(true);
    expect(products.favorites().map((p) => p.id)).toEqual([b.id]);
    products.setFavorite(b.id, false);
    expect(products.favorites()).toEqual([]);
  });
});

describe('AI history', () => {
  it('records requests and returns the parsed response', () => {
    const { aiHistory } = setup();
    const id = aiHistory.record({ kind: 'photo', status: 'ok', model: 'gemini-test', hintText: '  homemade ', response: { items: [] }, latencyMs: 1200, photoPath: 'file:///p.jpg' });
    expect(aiHistory.get(id)).toMatchObject({ kind: 'photo', status: 'ok', hintText: 'homemade', latencyMs: 1200 });
    expect(aiHistory.response(id)).toEqual({ items: [] });

    const failed = aiHistory.record({ kind: 'photo', status: 'error', error: 'AI_UNAVAILABLE' });
    expect(aiHistory.response(failed)).toBeNull();
    expect(aiHistory.recent()).toHaveLength(2);
  });

  it('links a saved meal to its analysis', () => {
    const { aiHistory, diary } = setup();
    const id = aiHistory.record({ kind: 'photo', status: 'ok' });
    const logId = diary.addEntry({
      localDate: '2026-12-11',
      eatenAt: 1,
      mealType: 'lunch',
      source: 'ai',
      aiAnalysisId: id,
      photoPath: 'file:///p.jpg',
      items: [{ name: 'Rice', quantity: 150, unit: 'g', grams: 150, calories: 195, proteinG: 4, carbsG: 42, fatG: 0.5, fiberG: 0.6, confidence: 0.7, verification: 'estimated' }],
    });
    expect(diary.getLog(logId)).toMatchObject({ aiAnalysisId: id, source: 'ai', photoPath: 'file:///p.jpg' });
    expect(diary.getLog(logId)!.items[0]!.confidence).toBe(0.7);
  });
});
