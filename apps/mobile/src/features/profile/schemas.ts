import type { HeightUnit, WeightUnit } from '@thrumwell/db';
import { z } from 'zod';

/**
 * Form schemas. Inputs are the raw strings from text fields; outputs are
 * numbers in the user's display units (convert to metric at save time).
 */
export function numberField(label: string, min: number, max: number, opts: { int?: boolean } = {}) {
  return z
    .string()
    .trim()
    .min(1, `Enter ${label}`)
    .transform((s) => Number(s.replace(',', '.')))
    .pipe(
      (opts.int ? z.number().int(`${label} must be a whole number`) : z.number({ invalid_type_error: `Enter a valid ${label}` }))
        .min(min, `${capitalize(label)} must be at least ${min}`)
        .max(max, `${capitalize(label)} must be at most ${max}`),
    );
}

function optionalNumberField(label: string, min: number, max: number) {
  return z.union([z.literal('').transform(() => null), numberField(label, min, max)]);
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const SEXES = ['female', 'male'] as const;
export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const;
export const GOAL_TYPES = ['cut', 'maintain', 'bulk'] as const;

const HEIGHT_BOUNDS: Record<HeightUnit, [number, number]> = { cm: [100, 250], in: [39, 98] };
const WEIGHT_BOUNDS: Record<WeightUnit, [number, number]> = { kg: [30, 300], lb: [66, 660] };

export function bodySchema(units: { weight: WeightUnit; height: HeightUnit }) {
  const [hMin, hMax] = HEIGHT_BOUNDS[units.height];
  const [wMin, wMax] = WEIGHT_BOUNDS[units.weight];
  return z.object({
    name: z.string().trim().max(40, 'Keep the name under 40 characters'),
    sex: z.enum(SEXES),
    // Mifflin-St Jeor is validated for adults.
    age: numberField('age', 16, 100, { int: true }),
    height: numberField('height', hMin, hMax),
    weight: numberField('weight', wMin, wMax),
    activityLevel: z.enum(ACTIVITY_LEVELS),
  });
}

export type BodyFormInput = z.input<ReturnType<typeof bodySchema>>;
export type BodyFormOutput = z.output<ReturnType<typeof bodySchema>>;

/** Goal type + optional target weight, checked against the current weight's direction. */
export function goalSchema(weightUnit: WeightUnit, currentWeight: number) {
  const [wMin, wMax] = WEIGHT_BOUNDS[weightUnit];
  return z
    .object({
      goalType: z.enum(GOAL_TYPES),
      targetWeight: optionalNumberField('target weight', wMin, wMax),
    })
    .superRefine((v, ctx) => {
      if (v.targetWeight == null || v.goalType === 'maintain') return;
      if (v.goalType === 'cut' && v.targetWeight >= currentWeight) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetWeight'],
          message: 'To lose weight, set a target below your current weight',
        });
      }
      if (v.goalType === 'bulk' && v.targetWeight <= currentWeight) {
        ctx.addIssue({
          code: 'custom',
          path: ['targetWeight'],
          message: 'To gain weight, set a target above your current weight',
        });
      }
    });
}

export type GoalFormInput = z.input<ReturnType<typeof goalSchema>>;
export type GoalFormOutput = z.output<ReturnType<typeof goalSchema>>;

export const targetsSchema = z.object({
  calorieTarget: numberField('calories', 1000, 6000, { int: true }),
  proteinTargetG: numberField('protein', 0, 500, { int: true }),
  carbsTargetG: numberField('carbs', 0, 900, { int: true }),
  fatTargetG: numberField('fat', 0, 300, { int: true }),
  fiberTargetG: numberField('fiber', 0, 100, { int: true }),
});

export type TargetsFormInput = z.input<typeof targetsSchema>;
export type TargetsFormOutput = z.output<typeof targetsSchema>;
