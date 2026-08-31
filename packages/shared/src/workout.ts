import { z } from 'zod';
import { isoDateTime, workoutTypeSchema } from './common.js';

export const strengthSetSchema = z.object({
  reps: z.number().int().min(0).max(1000),
  weightKg: z.number().min(0).max(1000),
});

export const strengthExerciseSchema = z.object({
  name: z.string().min(1).max(80),
  sets: z.array(strengthSetSchema).min(1).max(30),
});

export const createWorkoutSchema = z
  .object({
    performedAt: isoDateTime,
    type: workoutTypeSchema,
    notes: z.string().max(1000).optional(),
    // strength
    exercises: z.array(strengthExerciseSchema).max(40).optional(),
    // cardio / other
    activity: z.string().max(40).optional(),
    durationMin: z.number().int().min(1).max(600).optional(),
    distanceKm: z.number().min(0).max(500).optional(),
    // client may send its own estimate; server recomputes authoritative value
    estCaloriesBurned: z.number().int().min(0).max(10000).optional(),
  })
  .refine((v) => v.type !== 'strength' || (v.exercises && v.exercises.length > 0), {
    message: 'strength workouts need at least one exercise',
    path: ['exercises'],
  })
  .refine((v) => v.type === 'strength' || typeof v.durationMin === 'number', {
    message: 'cardio workouts need a duration',
    path: ['durationMin'],
  });

export const updateWorkoutSchema = z.object({
  performedAt: isoDateTime.optional(),
  notes: z.string().max(1000).optional(),
  exercises: z.array(strengthExerciseSchema).max(40).optional(),
  activity: z.string().max(40).optional(),
  durationMin: z.number().int().min(1).max(600).optional(),
  distanceKm: z.number().min(0).max(500).optional(),
});

export type StrengthSet = z.infer<typeof strengthSetSchema>;
export type StrengthExercise = z.infer<typeof strengthExerciseSchema>;
export type CreateWorkoutDto = z.infer<typeof createWorkoutSchema>;
export type UpdateWorkoutDto = z.infer<typeof updateWorkoutSchema>;
