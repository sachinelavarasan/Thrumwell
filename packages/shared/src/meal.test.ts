import { describe, expect, it } from 'vitest';
import { geminiFoodAnalysisSchema, createMealSchema } from './meal.js';

describe('geminiFoodAnalysisSchema', () => {
  it('accepts a well-formed analysis and applies defaults', () => {
    const parsed = geminiFoodAnalysisSchema.parse({
      items: [
        { name: 'grilled chicken breast', portionGrams: 150, calories: 248, proteinG: 46.5, carbsG: 0, fatG: 5.4, fiberG: 0, confidence: 0.8 },
      ],
      totalCalories: 248,
      totalProteinG: 46.5,
      totalCarbsG: 0,
      totalFatG: 5.4,
    });
    expect(parsed.notes).toBe('');
    expect(parsed.lowConfidence).toBe(false);
    expect(parsed.noFoodDetected).toBe(false);
  });

  it('rejects negative macros', () => {
    const r = geminiFoodAnalysisSchema.safeParse({
      items: [{ name: 'x', portionGrams: 10, calories: -1, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }],
      totalCalories: 0,
      totalProteinG: 0,
      totalCarbsG: 0,
      totalFatG: 0,
    });
    expect(r.success).toBe(false);
  });
});

describe('createMealSchema', () => {
  it('requires at least one item', () => {
    const r = createMealSchema.safeParse({
      eatenAt: new Date().toISOString(),
      mealType: 'lunch',
      items: [],
      source: 'manual',
    });
    expect(r.success).toBe(false);
  });
});
