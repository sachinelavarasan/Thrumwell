import { z } from 'zod';
import { isoDateTime, mealTypeSchema } from './common.js';

/** One food line item. Shared by the Gemini response, request DTOs and storage. */
export const foodItemSchema = z.object({
  name: z.string().min(1).max(120),
  portionGrams: z.number().min(0).max(5000),
  calories: z.number().min(0).max(10000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(1000),
  fatG: z.number().min(0).max(1000),
  fiberG: z.number().min(0).max(500),
  confidence: z.number().min(0).max(1).optional(),
});

export const mealTotalsSchema = z.object({
  calories: z.number().min(0),
  proteinG: z.number().min(0),
  carbsG: z.number().min(0),
  fatG: z.number().min(0),
});

/**
 * The exact shape Gemini must return. Mirrored as a JSON `responseSchema` in the
 * API's GeminiService so the model output is deterministic and parseable.
 */
export const geminiFoodAnalysisSchema = z.object({
  items: z.array(foodItemSchema).max(30),
  totalCalories: z.number().min(0),
  totalProteinG: z.number().min(0),
  totalCarbsG: z.number().min(0),
  totalFatG: z.number().min(0),
  notes: z.string().max(2000).default(''),
  lowConfidence: z.boolean().default(false),
  noFoodDetected: z.boolean().default(false),
});

export const analyzeMealRequestSchema = z.object({
  photoUrl: z.string().url(),
  photoPublicId: z.string().optional(),
  hintText: z.string().max(280).optional(),
});

export const createMealSchema = z.object({
  eatenAt: isoDateTime,
  mealType: mealTypeSchema,
  photoUrl: z.string().url().optional(),
  photoPublicId: z.string().optional(),
  items: z.array(foodItemSchema).min(1).max(30),
  source: z.enum(['gemini', 'manual', 'edited']),
});

export const updateMealSchema = createMealSchema.partial().extend({
  items: z.array(foodItemSchema).min(1).max(30).optional(),
});

export const listMealsQuerySchema = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export type FoodItem = z.infer<typeof foodItemSchema>;
export type MealTotals = z.infer<typeof mealTotalsSchema>;
export type GeminiFoodAnalysis = z.infer<typeof geminiFoodAnalysisSchema>;
export type AnalyzeMealRequestDto = z.infer<typeof analyzeMealRequestSchema>;
export type CreateMealDto = z.infer<typeof createMealSchema>;
export type UpdateMealDto = z.infer<typeof updateMealSchema>;
export type ListMealsQueryDto = z.infer<typeof listMealsQuerySchema>;

export interface Meal {
  id: string;
  eatenAt: string;
  mealType: z.infer<typeof mealTypeSchema>;
  photoUrl: string | null;
  photoPublicId: string | null;
  items: FoodItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  source: 'gemini' | 'manual' | 'edited';
  createdAt: string;
}
