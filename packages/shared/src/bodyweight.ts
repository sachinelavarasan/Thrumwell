import { z } from 'zod';
import { isoDateTime } from './common.js';

export const createBodyweightSchema = z.object({
  measuredAt: isoDateTime,
  weightKg: z.number().min(20).max(400),
});

export const bodyweightSeriesQuerySchema = z.object({
  from: isoDateTime.optional(),
  to: isoDateTime.optional(),
});

export type CreateBodyweightDto = z.infer<typeof createBodyweightSchema>;
export type BodyweightSeriesQueryDto = z.infer<typeof bodyweightSeriesQuerySchema>;
