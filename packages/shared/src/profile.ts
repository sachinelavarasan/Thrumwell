import { z } from 'zod';
import { activityLevelSchema, goalTypeSchema, isoDateTime, sexSchema } from './common.js';

export const updateProfileSchema = z.object({
  sex: sexSchema,
  birthYear: z.number().int().min(1900).max(new Date().getFullYear()),
  heightCm: z.number().min(80).max(260),
  activityLevel: activityLevelSchema,
  units: z.enum(['kg', 'lb']).default('kg'),
});

export const updateGoalSchema = z.object({
  goalType: goalTypeSchema,
  calorieTarget: z.number().int().min(800).max(8000),
  proteinTargetG: z.number().int().min(0).max(600),
  carbsTargetG: z.number().int().min(0).max(1200),
  fatTargetG: z.number().int().min(0).max(400),
  startWeightKg: z.number().min(20).max(400).optional(),
  targetWeightKg: z.number().min(20).max(400).optional(),
  programStart: isoDateTime.optional(),
  programEnd: isoDateTime.optional(),
});

/** Request the server to compute suggested targets from a body profile. */
export const suggestTargetsRequestSchema = z.object({
  sex: sexSchema,
  birthYear: z.number().int(),
  heightCm: z.number(),
  weightKg: z.number().min(20).max(400),
  activityLevel: activityLevelSchema,
  goalType: goalTypeSchema,
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
export type UpdateGoalDto = z.infer<typeof updateGoalSchema>;
export type SuggestTargetsRequestDto = z.infer<typeof suggestTargetsRequestSchema>;
