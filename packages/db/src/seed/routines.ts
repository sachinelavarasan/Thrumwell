import type { RoutineItem } from '../schema.js';
import { seedExerciseId } from './seed.js';

export interface StarterRoutine {
  slug: string;
  name: string;
  items: RoutineItem[];
}

const item = (slug: string, sets: number, repsMin: number, repsMax: number, restSec: number): RoutineItem => ({
  exerciseId: seedExerciseId(slug), sets, repsMin, repsMax, restSec,
});

/** Common splits to start from. Copied into the user's own routines when saved, never changed behind their back. */
export const STARTER_ROUTINES: readonly StarterRoutine[] = [
  {
    slug: 'push',
    name: 'Push',
    items: [
      item('bench_press', 3, 6, 10, 150),
      item('overhead_press', 3, 8, 12, 120),
      item('incline_db_press', 3, 8, 12, 90),
      item('lateral_raise', 3, 12, 15, 60),
      item('tricep_pushdown', 3, 10, 15, 60),
    ],
  },
  {
    slug: 'pull',
    name: 'Pull',
    items: [
      item('barbell_row', 3, 6, 10, 150),
      item('lat_pulldown', 3, 8, 12, 90),
      item('seated_cable_row', 3, 8, 12, 90),
      item('face_pull', 3, 12, 15, 60),
      item('db_curl', 3, 10, 15, 60),
    ],
  },
  {
    slug: 'legs',
    name: 'Legs',
    items: [
      item('back_squat', 3, 6, 10, 180),
      item('romanian_deadlift', 3, 8, 12, 120),
      item('leg_press', 3, 10, 15, 90),
      item('leg_curl', 3, 10, 15, 60),
      item('calf_raise', 3, 12, 15, 60),
    ],
  },
  {
    slug: 'full-body',
    name: 'Full body',
    items: [
      item('back_squat', 3, 6, 10, 180),
      item('bench_press', 3, 6, 10, 150),
      item('barbell_row', 3, 8, 12, 120),
      item('overhead_press', 2, 8, 12, 90),
      item('hanging_leg_raise', 2, 8, 15, 60),
    ],
  },
];
