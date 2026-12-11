/**
 * Cardio calorie estimates (plan §9): MET × intensity, from the 2011/2024
 * Compendium of Physical Activities, rounded to typical values. Always an
 * estimate — heart rate is recorded but not used, to avoid false precision.
 */

export const CARDIO_ACTIVITIES = [
  'walking',
  'running',
  'cycling',
  'swimming',
  'rowing',
  'elliptical',
  'hiking',
  'stair_climber',
  'jump_rope',
  'hiit',
  'yoga',
  'sports',
  'other',
] as const;
export type CardioActivity = (typeof CARDIO_ACTIVITIES)[number];

export const INTENSITIES = ['light', 'moderate', 'vigorous'] as const;
export type Intensity = (typeof INTENSITIES)[number];

/** MET by activity and intensity. */
export const CARDIO_MET: Record<CardioActivity, Record<Intensity, number>> = {
  walking: { light: 2.8, moderate: 3.5, vigorous: 5.0 }, // slow · ~5 km/h · brisk ~6.5 km/h
  running: { light: 7.0, moderate: 9.8, vigorous: 11.5 }, // jog · ~10 km/h · ~12 km/h
  cycling: { light: 5.8, moderate: 8.0, vigorous: 10.0 },
  swimming: { light: 5.8, moderate: 7.0, vigorous: 9.8 },
  rowing: { light: 4.8, moderate: 7.0, vigorous: 8.5 },
  elliptical: { light: 4.0, moderate: 5.0, vigorous: 6.5 },
  hiking: { light: 5.3, moderate: 6.0, vigorous: 7.8 },
  stair_climber: { light: 5.0, moderate: 7.0, vigorous: 9.0 },
  jump_rope: { light: 8.8, moderate: 11.8, vigorous: 12.3 },
  hiit: { light: 6.0, moderate: 8.0, vigorous: 10.0 },
  yoga: { light: 2.3, moderate: 2.8, vigorous: 4.0 },
  sports: { light: 4.5, moderate: 6.5, vigorous: 8.0 },
  other: { light: 3.0, moderate: 5.0, vigorous: 7.0 },
};

/** Activities where distance makes sense. */
export const DISTANCE_ACTIVITIES: readonly CardioActivity[] = ['walking', 'running', 'cycling', 'swimming', 'rowing', 'hiking'];

export const isCardioActivity = (v: unknown): v is CardioActivity =>
  typeof v === 'string' && (CARDIO_ACTIVITIES as readonly string[]).includes(v);

/** kcal = MET × 3.5 × kg / 200 × minutes (ACSM), rounded. */
export function estimateCardioCalories(input: {
  activity: CardioActivity;
  intensity: Intensity;
  minutes: number;
  bodyweightKg: number;
}): number {
  const { activity, intensity, minutes, bodyweightKg } = input;
  if (!(minutes > 0) || !(bodyweightKg > 0)) return 0;
  const met = CARDIO_MET[activity][intensity];
  return Math.round(((met * 3.5 * bodyweightKg) / 200) * minutes);
}

/** Average pace in min/km, or null without a distance. */
export function paceMinPerKm(minutes: number, distanceKm: number | null | undefined): number | null {
  if (!distanceKm || distanceKm <= 0 || !(minutes > 0)) return null;
  return Math.round((minutes / distanceKm) * 100) / 100;
}
