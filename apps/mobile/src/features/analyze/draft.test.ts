import { describe, expect, it } from '@jest/globals';
import { seedFoodId } from '@thrumwell/db';
import type { AiPhotoAnalysis, AiPhotoItem } from '@thrumwell/shared';

import { createTestDatabase } from '@/test/render';

import {
  draftFromAnalysis,
  isUncertain,
  manualItem,
  matchFood,
  needsNutrition,
  nutritionOf,
  renameItem,
  switchSource,
  toLogItems,
  totalsOf,
  withAiEstimate,
} from './draft';

const { foods } = createTestDatabase().repositories;

const ai = (over: Partial<AiPhotoItem>): AiPhotoItem => ({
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
  ...over,
});
const analysis = (items: AiPhotoItem[]): AiPhotoAnalysis => ({
  items,
  warnings: [],
  lowConfidence: false,
  noFoodDetected: false,
  notes: '',
});

describe('matching the local food database', () => {
  it('matches whole phrases at word starts, including local names', () => {
    expect(matchFood(foods, 'Idli')?.id).toBe(seedFoodId('idli'));
    expect(matchFood(foods, 'idly')?.id).toBe(seedFoodId('idli'));
    expect(matchFood(foods, 'Masala dosa')?.id).toBe(seedFoodId('dosa-masala'));
    expect(matchFood(foods, 'Grandma special laddu')).toBeNull();
    expect(matchFood(foods, '')).toBeNull();
  });
});

describe('review draft', () => {
  it('prefers database values, falls back to the AI estimate', () => {
    const [idli, unknown] = draftFromAnalysis(
      analysis([ai({}), ai({ name: 'Mystery curry', grams: 200, calories: 300, confidence: 0.4 })]),
      foods,
    );
    const idliFood = foods.get(seedFoodId('idli'))!;
    expect(idli).toMatchObject({ source: 'database', grams: 120 });
    expect(nutritionOf(idli!).calories).toBe(Math.round((idliFood.kcalPer100g * 120) / 100));
    expect(unknown).toMatchObject({ source: 'ai', food: null });
    expect(nutritionOf(unknown!).calories).toBe(300);
    expect(isUncertain(unknown!)).toBe(true);
    expect(isUncertain(idli!)).toBe(false);
  });

  it('rescales with grams and can switch between sources', () => {
    const [item] = draftFromAnalysis(analysis([ai({})]), foods);
    const asAi = switchSource(item!, 'ai');
    expect(nutritionOf(asAi).calories).toBe(180);
    expect(nutritionOf({ ...asAi, grams: 60 })).toMatchObject({ calories: 90, proteinG: 3, carbsG: 18 });
    expect(switchSource({ ...asAi, food: null }, 'database').source).toBe('ai');
  });

  it('re-matches on rename and keeps the AI estimate as fallback', () => {
    const [item] = draftFromAnalysis(analysis([ai({ name: 'Mystery curry', calories: 300, grams: 200 })]), foods);
    const renamed = renameItem(item!, 'Sambar', foods);
    expect(renamed).toMatchObject({ source: 'database', name: 'Sambar' });
    expect(renameItem(renamed, 'Something odd', foods)).toMatchObject({ source: 'ai', food: null });
  });

  it('manual items without a match need nutrition until estimated', () => {
    const item = manualItem('Paati laddu', 40, foods);
    expect(needsNutrition(item)).toBe(true);
    expect(nutritionOf(item).calories).toBe(0);
    expect(() => toLogItems([item])).toThrow(/no nutrition/);

    const est = withAiEstimate(
      item,
      { calories: 180, proteinG: 4, carbsG: 22, fatG: 8, fiberG: 1, confidence: 0.6, unknownFood: false },
      40,
    );
    expect(est.source).toBe('ai');
    expect(nutritionOf(est).calories).toBe(180);
    expect(
      withAiEstimate(item, { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, confidence: 0, unknownFood: true }, 40)
        .source,
    ).toBe('none');
    expect(manualItem('Chapati', 40, foods).source).toBe('database');
  });

  it('builds diary items with provenance', () => {
    const items = draftFromAnalysis(analysis([ai({}), ai({ name: 'Mystery curry', confidence: 0.4 })]), foods);
    const [db, est] = toLogItems(items);
    expect(db).toMatchObject({
      foodItemId: seedFoodId('idli'),
      unit: 'g',
      quantity: 120,
      confidence: null,
      verification: 'estimated',
    });
    expect(est).toMatchObject({ foodItemId: null, confidence: 0.4, verification: 'estimated', calories: 180 });
    expect(totalsOf(items).calories).toBe(db!.calories + est!.calories);
  });
});
