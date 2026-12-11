import { describe, expect, it } from 'vitest';

import { aiItemRequestSchema, aiPhotoAnalysisSchema, aiPhotoRequestSchema } from './ai.js';
import { isValidBarcode, normalizeOffProduct } from './barcode.js';

describe('AI contract', () => {
  const item = {
    name: 'Idli',
    portion: '3 pieces',
    grams: 120,
    confidence: 0.8,
    description: 'Steamed rice cakes',
    calories: 160,
    proteinG: 5.4,
    carbsG: 33.6,
    fatG: 0.6,
    fiberG: 1.8,
  };

  it('accepts a well-formed analysis and fills defaults', () => {
    const a = aiPhotoAnalysisSchema.parse({ items: [{ ...item, portion: undefined, description: undefined }], lowConfidence: false, noFoodDetected: false });
    expect(a.warnings).toEqual([]);
    expect(a.items[0]).toMatchObject({ portion: '', description: '' });
  });

  it('rejects out-of-range or missing values', () => {
    const base = { lowConfidence: false, noFoodDetected: false };
    expect(aiPhotoAnalysisSchema.safeParse({ ...base, items: [{ ...item, confidence: 1.5 }] }).success).toBe(false);
    expect(aiPhotoAnalysisSchema.safeParse({ ...base, items: [{ ...item, calories: -1 }] }).success).toBe(false);
    expect(aiPhotoAnalysisSchema.safeParse({ ...base, items: [{ ...item, name: '' }] }).success).toBe(false);
    expect(aiPhotoAnalysisSchema.safeParse({ items: [] }).success).toBe(false);
  });

  it('validates requests', () => {
    expect(aiPhotoRequestSchema.parse({ imageBase64: 'aGVsbG8=' }).mimeType).toBe('image/jpeg');
    expect(aiPhotoRequestSchema.safeParse({ imageBase64: 'not base64!' }).success).toBe(false);
    expect(aiPhotoRequestSchema.safeParse({ imageBase64: 'aGVsbG8=', mimeType: 'image/gif' }).success).toBe(false);
    expect(aiItemRequestSchema.safeParse({ name: ' ', grams: 100 }).success).toBe(false);
    expect(aiItemRequestSchema.safeParse({ name: 'Dosa', grams: 0 }).success).toBe(false);
  });
});

describe('barcodes', () => {
  it('checks GS1 check digits', () => {
    expect(isValidBarcode('8901058851298')).toBe(true); // EAN-13
    expect(isValidBarcode('8901058851299')).toBe(false);
    expect(isValidBarcode('036000291452')).toBe(true); // UPC-A
    expect(isValidBarcode('96385074')).toBe(true); // EAN-8
    expect(isValidBarcode('12345')).toBe(false);
    expect(isValidBarcode('abcdefghijklm')).toBe(false);
  });

  it('normalises an Open Food Facts product', () => {
    const r = normalizeOffProduct('8901058851298', {
      status: 1,
      product: {
        product_name: ' Masala Noodles ',
        brands: 'Maggi, Nestlé',
        serving_quantity: '70',
        image_front_small_url: 'https://images.openfoodfacts.org/x.jpg',
        nutriments: { 'energy-kcal_100g': 427, proteins_100g: '8.9', carbohydrates_100g: 61.7, fat_100g: 15.8, fiber_100g: 2.04 },
      },
    });
    expect(r).toEqual({
      ok: true,
      product: {
        barcode: '8901058851298',
        name: 'Masala Noodles',
        brand: 'Maggi',
        servingGrams: 70,
        kcalPer100g: 427,
        proteinPer100g: 8.9,
        carbsPer100g: 61.7,
        fatPer100g: 15.8,
        fiberPer100g: 2,
        imageUrl: 'https://images.openfoodfacts.org/x.jpg',
      },
    });
  });

  it('converts kJ, clamps nonsense and handles missing data', () => {
    const r = normalizeOffProduct('96385074', { status: 1, product: { nutriments: { energy_100g: 1674, fat_100g: 250 } } });
    expect(r.ok && r.product).toMatchObject({ name: 'Product 96385074', kcalPer100g: 400, fatPer100g: 100, brand: null, servingGrams: null });
    expect(normalizeOffProduct('96385074', { status: 0 })).toEqual({ ok: false, reason: 'not_found' });
    expect(normalizeOffProduct('96385074', { status: 1, product: { nutriments: {} } })).toEqual({ ok: false, reason: 'no_nutrition' });
    expect(normalizeOffProduct('96385074', 'nope')).toEqual({ ok: false, reason: 'invalid_response' });
  });
});
