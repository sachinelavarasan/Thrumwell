import type { ActivityLevel, GoalType, Sex } from '@thrumwell/nutrition-core';

export const SEX_LABEL: Record<Sex, string> = { female: 'Female', male: 'Male' };

export const ACTIVITY_LABEL: Record<ActivityLevel, { label: string; description: string }> = {
  sedentary: { label: 'Sedentary', description: 'Desk job, little or no exercise' },
  light: { label: 'Lightly active', description: 'Light exercise 1–3 days a week' },
  moderate: { label: 'Moderately active', description: 'Exercise 3–5 days a week' },
  active: { label: 'Very active', description: 'Hard exercise 6–7 days a week' },
  very_active: { label: 'Extremely active', description: 'Physical job plus daily training' },
};

export const GOAL_LABEL: Record<GoalType, { label: string; description: string }> = {
  cut: { label: 'Lose weight', description: '≈500 kcal a day below maintenance' },
  maintain: { label: 'Maintain weight', description: 'Eat at your estimated maintenance' },
  bulk: { label: 'Gain weight', description: '≈300 kcal a day above maintenance' },
};

export const formatInt = (n: number) => Math.round(n).toLocaleString();
