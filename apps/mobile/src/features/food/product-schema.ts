import type { ProductInput, ProductRecord } from '@thrumwell/db';
import { isValidBarcode } from '@thrumwell/shared';
import { z } from 'zod';

import { numberField } from '@/features/profile/schemas';

const optional = (label: string, min: number, max: number) =>
  z.union([z.literal('').transform(() => null), numberField(label, min, max)]);
const grams = (label: string) => z.union([z.literal('').transform(() => 0), numberField(label, 0, 100)]);

/** Product values as printed on the pack (per 100 g). */
export const productSchema = z
  .object({
    barcode: z.string().trim().refine(isValidBarcode, 'Enter a valid barcode number'),
    name: z.string().trim().min(1, 'Enter a name').max(120, 'Keep the name under 120 characters'),
    brand: z.string().trim().max(80, 'Keep the brand under 80 characters'),
    servingGrams: optional('serving size', 1, 2000),
    calories: numberField('calories', 0, 900),
    protein: grams('protein'),
    carbs: grams('carbs'),
    fat: grams('fat'),
    fiber: grams('fiber'),
  })
  .refine((v) => v.protein + v.carbs + v.fat + v.fiber <= 105, {
    path: ['fat'],
    message: 'Protein, carbs, fat and fiber add up to more than 100 g per 100 g',
  });

export type ProductFormInput = z.input<typeof productSchema>;
export type ProductFormOutput = z.output<typeof productSchema>;

export const toProductInput = (v: ProductFormOutput): ProductInput => ({
  barcode: v.barcode,
  name: v.name,
  brand: v.brand || null,
  servingGrams: v.servingGrams,
  kcalPer100g: v.calories,
  proteinPer100g: v.protein,
  carbsPer100g: v.carbs,
  fatPer100g: v.fat,
  fiberPer100g: v.fiber,
});

export function productDefaults(p: ProductRecord | null, barcode = ''): ProductFormInput {
  if (!p) return { barcode, name: '', brand: '', servingGrams: '', calories: '', protein: '', carbs: '', fat: '', fiber: '' };
  return {
    barcode: p.barcode,
    name: p.name,
    brand: p.brand ?? '',
    servingGrams: p.servingGrams != null ? String(p.servingGrams) : '',
    calories: String(p.kcalPer100g),
    protein: String(p.proteinPer100g),
    carbs: String(p.carbsPer100g),
    fat: String(p.fatPer100g),
    fiber: String(p.fiberPer100g),
  };
}
