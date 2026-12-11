import type { CustomFoodInput, FoodRecord } from '@thrumwell/db';
import { z } from 'zod';

import { numberField } from '@/features/profile/schemas';

export const NUTRITION_BASES = ['100g', 'serving'] as const;
export type NutritionBasis = (typeof NUTRITION_BASES)[number];

const optionalGrams = (label: string) => z.union([z.literal('').transform(() => 0), numberField(label, 0, 2000)]);

/**
 * Custom food form. Nutrition can be typed per 100 g or per serving (as on a
 * label); it is always stored per 100 g.
 */
export const customFoodSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a name').max(80, 'Keep the name under 80 characters'),
    servingUnit: z
      .string()
      .trim()
      .min(1, 'Enter a unit, e.g. piece, bowl or g')
      .max(20, 'Keep the unit short')
      .transform((s) => s.toLowerCase()),
    servingGrams: numberField('serving size', 1, 2000),
    basis: z.enum(NUTRITION_BASES),
    calories: numberField('calories', 0, 10000),
    protein: optionalGrams('protein'),
    carbs: optionalGrams('carbs'),
    fat: optionalGrams('fat'),
    fiber: optionalGrams('fiber'),
  })
  .superRefine((v, ctx) => {
    const per = v.basis === 'serving' ? 100 / v.servingGrams : 1;
    if (v.calories * per > 900) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['calories'],
        message: 'That is more than 900 kcal per 100 g — check the value and the serving size',
      });
    }
    if ((v.protein + v.carbs + v.fat + v.fiber) * per > 105) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fat'],
        message: 'Protein, carbs, fat and fiber add up to more than 100 g per 100 g',
      });
    }
  });

export type CustomFoodFormInput = z.input<typeof customFoodSchema>;
export type CustomFoodFormOutput = z.output<typeof customFoodSchema>;

const r1 = (n: number) => Math.round(n * 10) / 10;

export function toCustomFoodInput(v: CustomFoodFormOutput): CustomFoodInput {
  const per = v.basis === 'serving' ? 100 / v.servingGrams : 1;
  return {
    name: v.name,
    servingUnit: v.servingUnit,
    servingGrams: v.servingGrams,
    kcalPer100g: Math.round(v.calories * per),
    proteinPer100g: r1(v.protein * per),
    carbsPer100g: r1(v.carbs * per),
    fatPer100g: r1(v.fat * per),
    fiberPer100g: r1(v.fiber * per),
  };
}

export function customFoodDefaults(food?: FoodRecord | null, name = ''): CustomFoodFormInput {
  if (!food) {
    return {
      name,
      servingUnit: 'serving',
      servingGrams: '100',
      basis: '100g',
      calories: '',
      protein: '',
      carbs: '',
      fat: '',
      fiber: '',
    };
  }
  return {
    name: food.name,
    servingUnit: food.servingUnit,
    servingGrams: String(food.servingGrams),
    basis: '100g',
    calories: String(food.kcalPer100g),
    protein: String(food.proteinPer100g),
    carbs: String(food.carbsPer100g),
    fat: String(food.fatPer100g),
    fiber: String(food.fiberPer100g),
  };
}
