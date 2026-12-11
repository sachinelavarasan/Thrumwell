import type { TargetsSource } from '@thrumwell/db';
import type { NutritionTargets } from '@thrumwell/nutrition-core';

import type { TargetsFormInput, TargetsFormOutput } from '@/features/profile/schemas';

export const TARGET_KEYS = [
  'calorieTarget',
  'proteinTargetG',
  'carbsTargetG',
  'fatTargetG',
  'fiberTargetG',
] as const satisfies readonly (keyof NutritionTargets)[];

export function targetsToInput(t: NutritionTargets): TargetsFormInput {
  return {
    calorieTarget: String(t.calorieTarget),
    proteinTargetG: String(t.proteinTargetG),
    carbsTargetG: String(t.carbsTargetG),
    fatTargetG: String(t.fatTargetG),
    fiberTargetG: String(t.fiberTargetG),
  };
}

/** Targets count as "suggested" only while every value equals the suggestion. */
export function targetsSourceFor(values: TargetsFormOutput, suggested: NutritionTargets | null): TargetsSource {
  if (!suggested) return 'custom';
  return TARGET_KEYS.every((k) => values[k] === suggested[k]) ? 'suggested' : 'custom';
}
