import { z } from 'zod';

/**
 * Barcode helpers + Open Food Facts normalisation. Pure: the app performs the
 * HTTP request itself (OFF is public, no secrets) and feeds the JSON here.
 */

/** GS1 check digit for EAN-8, UPC-A (12), EAN-13 and ITF-14. */
export function isValidBarcode(raw: string): boolean {
  const code = raw.trim();
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export const OFF_FIELDS = 'product_name,brands,nutriments,serving_quantity,image_front_small_url';

export const offProductUrl = (code: string) =>
  `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`;

const looseNumber = z.union([z.number(), z.string()]).optional().nullable();

const offResponseSchema = z.object({
  status: z.union([z.number(), z.string()]).optional(),
  product: z
    .object({
      product_name: z.string().optional().nullable(),
      brands: z.string().optional().nullable(),
      serving_quantity: looseNumber,
      image_front_small_url: z.string().optional().nullable(),
      nutriments: z.record(z.unknown()).optional().nullable(),
    })
    .passthrough()
    .optional()
    .nullable(),
});

export interface NormalizedProduct {
  barcode: string;
  name: string;
  brand: string | null;
  servingGrams: number | null;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  imageUrl: string | null;
}

export type OffResult =
  | { ok: true; product: NormalizedProduct }
  | { ok: false; reason: 'not_found' | 'no_nutrition' | 'invalid_response' };

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Turn an OFF `/api/v2/product` JSON body into our per-100 g shape. */
export function normalizeOffProduct(barcode: string, body: unknown): OffResult {
  const parsed = offResponseSchema.safeParse(body);
  if (!parsed.success) return { ok: false, reason: 'invalid_response' };
  const { status, product } = parsed.data;
  if (Number(status) !== 1 || !product) return { ok: false, reason: 'not_found' };

  const n = product.nutriments ?? {};
  const kj = num(n['energy_100g']);
  const kcal = num(n['energy-kcal_100g']) ?? (kj != null ? kj / 4.184 : null);
  const values = {
    kcalPer100g: Math.round(clamp(kcal ?? 0, 0, 900)),
    proteinPer100g: r1(clamp(num(n['proteins_100g']) ?? 0, 0, 100)),
    carbsPer100g: r1(clamp(num(n['carbohydrates_100g']) ?? 0, 0, 100)),
    fatPer100g: r1(clamp(num(n['fat_100g']) ?? 0, 0, 100)),
    fiberPer100g: r1(clamp(num(n['fiber_100g']) ?? 0, 0, 100)),
  };
  if (values.kcalPer100g === 0 && values.proteinPer100g === 0 && values.carbsPer100g === 0 && values.fatPer100g === 0) {
    return { ok: false, reason: 'no_nutrition' };
  }

  const serving = num(product.serving_quantity);
  const image = product.image_front_small_url?.trim() ?? '';
  return {
    ok: true,
    product: {
      barcode,
      name: (product.product_name ?? '').trim().slice(0, 120) || `Product ${barcode}`,
      brand: (product.brands ?? '').split(',')[0]?.trim().slice(0, 80) || null,
      servingGrams: serving != null && serving > 0 && serving <= 2000 ? r1(serving) : null,
      ...values,
      imageUrl: image.startsWith('https://') ? image : null,
    },
  };
}
