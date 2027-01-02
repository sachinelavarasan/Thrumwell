import {
  ACTIVE_KCAL_GOAL_MAX,
  ACTIVE_KCAL_GOAL_MIN,
  DISTANCE_GOAL_MAX_KM,
  DISTANCE_GOAL_MIN_KM,
  STEPS_GOAL_MAX,
  STEPS_GOAL_MIN,
  WATER_GOAL_MAX_ML,
  WATER_GOAL_MIN_ML,
} from '@thrumwell/db';

import type { IconName } from '@/components/ui';
import { parsePositive } from '@/features/food/format';
import type { Tone } from '@/theme/tokens';

export type DailyGoalKey = 'dailyWaterGoalMl' | 'dailyStepsGoal' | 'dailyDistanceGoalKm' | 'dailyActiveKcalGoal';

export interface DailyGoalSpec {
  key: DailyGoalKey;
  label: string;
  icon: IconName;
  tone: Tone;
  /** What the goal does, in one line. */
  hint: string;
  /** Unit typed in. */
  unit: string;
  placeholder: string;
  /** Range and rounding in the unit typed in. */
  min: number;
  max: number;
  decimals: 0 | 1 | 2;
  /** Stored value per typed unit (litres are kept as ml). */
  scale: number;
}

export const WATER_GOAL: DailyGoalSpec = {
  key: 'dailyWaterGoalMl',
  label: 'Water goal',
  icon: 'cup-water',
  tone: 'water',
  hint: 'Today shows how many glasses are left.',
  unit: 'L',
  placeholder: 'e.g. 2.5',
  min: WATER_GOAL_MIN_ML / 1000,
  max: WATER_GOAL_MAX_ML / 1000,
  decimals: 2,
  scale: 1000,
};

export const STEPS_GOAL: DailyGoalSpec = {
  key: 'dailyStepsGoal',
  label: 'Steps goal',
  icon: 'shoe-print',
  tone: 'activity',
  hint: 'Fills the steps ring on Activity.',
  unit: 'steps',
  placeholder: 'e.g. 8000',
  min: STEPS_GOAL_MIN,
  max: STEPS_GOAL_MAX,
  decimals: 0,
  scale: 1,
};

export const DISTANCE_GOAL: DailyGoalSpec = {
  key: 'dailyDistanceGoalKm',
  label: 'Distance goal',
  icon: 'map-marker-distance',
  tone: 'activity',
  hint: 'Compared with the day’s distance.',
  unit: 'km',
  placeholder: 'e.g. 6',
  min: DISTANCE_GOAL_MIN_KM,
  max: DISTANCE_GOAL_MAX_KM,
  decimals: 1,
  scale: 1,
};

export const ACTIVE_GOAL: DailyGoalSpec = {
  key: 'dailyActiveKcalGoal',
  label: 'Active energy goal',
  icon: 'fire',
  tone: 'calories',
  hint: 'Never changes your food budget.',
  unit: 'kcal',
  placeholder: 'e.g. 400',
  min: ACTIVE_KCAL_GOAL_MIN,
  max: ACTIVE_KCAL_GOAL_MAX,
  decimals: 0,
  scale: 1,
};

export const DAILY_GOALS = [WATER_GOAL, STEPS_GOAL, DISTANCE_GOAL, ACTIVE_GOAL];

/** The stored value for what was typed: 0 (no goal) when empty, null when it isn't a goal in range. */
export function parseDailyGoal(text: string, spec: DailyGoalSpec): number | null {
  if (!text.trim()) return 0;
  // Whole-number goals may be typed with thousands separators; others with a decimal comma.
  const n = spec.decimals === 0 ? Number(text.replace(/[,\s]/g, '')) : parsePositive(text);
  if (n == null || !Number.isFinite(n) || (spec.decimals === 0 && !Number.isInteger(n))) return null;
  const rounded = Math.round(n * 10 ** spec.decimals) / 10 ** spec.decimals;
  return rounded >= spec.min && rounded <= spec.max ? Math.round(rounded * spec.scale * 10) / 10 : null;
}

export const dailyGoalText = (stored: number, spec: DailyGoalSpec) => (stored > 0 ? String(stored / spec.scale) : '');
