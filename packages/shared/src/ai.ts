import { z } from 'zod';

/**
 * Contract between the app and the AI gateway (apps/api). Both sides validate
 * with these schemas: the gateway validates Gemini's output before replying,
 * and the app validates the reply again before showing it (never trust the
 * network). Nutrition values are for the whole estimated portion.
 */

export const AI_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** ~4 MB of base64 ≈ 3 MB image; the app sends ~1024 px JPEGs well under this. */
export const AI_MAX_IMAGE_BASE64_CHARS = 4_000_000;

export const aiPhotoRequestSchema = z.object({
  imageBase64: z
    .string()
    .min(1, 'imageBase64 is required')
    .max(AI_MAX_IMAGE_BASE64_CHARS, 'Image is too large')
    .regex(/^[A-Za-z0-9+/=\s]+$/, 'imageBase64 must be base64'),
  mimeType: z.enum(AI_IMAGE_MIME_TYPES).default('image/jpeg'),
  /** Optional user context, e.g. "homemade, cooked in ghee". */
  hint: z.string().trim().max(200).optional(),
});
export type AiPhotoRequest = z.input<typeof aiPhotoRequestSchema>;

const grams = z.number().finite().min(0).max(500);

export const aiPhotoItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  /** Human portion, e.g. "1 bowl", "3 pieces". */
  portion: z.string().trim().max(80).default(''),
  /** Estimated weight of the portion in grams. */
  grams: z.number().finite().min(0).max(3000),
  /** 0–1. */
  confidence: z.number().finite().min(0).max(1),
  description: z.string().trim().max(300).default(''),
  calories: z.number().finite().min(0).max(5000),
  proteinG: grams,
  carbsG: grams,
  fatG: grams,
  fiberG: grams,
});
export type AiPhotoItem = z.output<typeof aiPhotoItemSchema>;

export const aiPhotoAnalysisSchema = z.object({
  items: z.array(aiPhotoItemSchema).max(20),
  /** Identification / portion caveats to show the user. */
  warnings: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  /** The photo does not allow a reliable portion estimate. */
  lowConfidence: z.boolean(),
  noFoodDetected: z.boolean(),
  notes: z.string().trim().max(500).default(''),
});
export type AiPhotoAnalysis = z.output<typeof aiPhotoAnalysisSchema>;

export const aiPhotoResponseSchema = z.object({
  analysis: aiPhotoAnalysisSchema,
  model: z.string().max(100),
});
export type AiPhotoResponse = z.output<typeof aiPhotoResponseSchema>;

export const aiItemRequestSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(120),
  grams: z.number().finite().min(1).max(3000),
});
export type AiItemRequest = z.input<typeof aiItemRequestSchema>;

export const aiItemEstimateSchema = z.object({
  calories: z.number().finite().min(0).max(5000),
  proteinG: grams,
  carbsG: grams,
  fatG: grams,
  fiberG: grams,
  confidence: z.number().finite().min(0).max(1),
  /** The name is not a recognisable food: values are zero. */
  unknownFood: z.boolean(),
});
export type AiItemEstimate = z.output<typeof aiItemEstimateSchema>;

export const aiItemResponseSchema = z.object({
  estimate: aiItemEstimateSchema,
  model: z.string().max(100),
});
export type AiItemResponse = z.output<typeof aiItemResponseSchema>;

/** Stable error codes the gateway returns in `{ statusCode, code, message }`. */
export const AI_ERROR_CODES = [
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'APP_NOT_VERIFIED',
  'TOO_MANY_REQUESTS',
  'ANALYSIS_FAILED',
  'AI_UNAVAILABLE',
] as const;
export type AiErrorCode = (typeof AI_ERROR_CODES)[number];

export const gatewayErrorSchema = z.object({
  statusCode: z.number(),
  code: z.string(),
  message: z.string(),
});
export type GatewayError = z.output<typeof gatewayErrorSchema>;
