import { z } from 'zod';

export const sexSchema = z.enum(['male', 'female']);
export const activityLevelSchema = z.enum([
  'sedentary',
  'light',
  'moderate',
  'active',
  'very_active',
]);
export const goalTypeSchema = z.enum(['cut', 'maintain', 'bulk']);
export const mealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
export const workoutTypeSchema = z.enum(['strength', 'cardio', 'other']);

export type Sex = z.infer<typeof sexSchema>;
export type ActivityLevel = z.infer<typeof activityLevelSchema>;
export type GoalType = z.infer<typeof goalTypeSchema>;
export type MealType = z.infer<typeof mealTypeSchema>;
export type WorkoutType = z.infer<typeof workoutTypeSchema>;

/** ISO datetime string accepted in request bodies. */
export const isoDateTime = z.string().datetime({ offset: true });
