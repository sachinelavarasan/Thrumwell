import type { CardioActivity } from '@thrumwell/nutrition-core';
import type { ExerciseCategory } from '../schema.js';

/**
 * Bundled exercise library. Strength: [slug, name, category]. Cardio:
 * [slug, name, activity] where activity keys nutrition-core CARDIO_MET.
 * Bump the version when changing either list.
 */
export const EXERCISE_SEED_VERSION = 1;

export type SeedStrength = readonly [slug: string, name: string, category: Exclude<ExerciseCategory, 'cardio'>];
export type SeedCardio = readonly [slug: string, name: string, activity: CardioActivity];

export const SEED_STRENGTH: readonly SeedStrength[] = [
  // chest
  ['bench_press', 'Bench press (barbell)', 'chest'],
  ['db_bench_press', 'Bench press (dumbbell)', 'chest'],
  ['incline_bench_press', 'Incline bench press', 'chest'],
  ['incline_db_press', 'Incline dumbbell press', 'chest'],
  ['decline_bench_press', 'Decline bench press', 'chest'],
  ['chest_fly', 'Chest fly (dumbbell)', 'chest'],
  ['cable_crossover', 'Cable crossover', 'chest'],
  ['machine_chest_press', 'Chest press (machine)', 'chest'],
  ['push_up', 'Push-up', 'chest'],
  ['dip', 'Dip', 'chest'],
  // back
  ['deadlift', 'Deadlift', 'back'],
  ['pull_up', 'Pull-up', 'back'],
  ['chin_up', 'Chin-up', 'back'],
  ['lat_pulldown', 'Lat pulldown', 'back'],
  ['barbell_row', 'Bent-over row (barbell)', 'back'],
  ['db_row', 'One-arm row (dumbbell)', 'back'],
  ['seated_cable_row', 'Seated cable row', 'back'],
  ['t_bar_row', 'T-bar row', 'back'],
  ['back_extension', 'Back extension', 'back'],
  ['face_pull', 'Face pull', 'back'],
  // shoulders
  ['overhead_press', 'Overhead press (barbell)', 'shoulders'],
  ['db_shoulder_press', 'Shoulder press (dumbbell)', 'shoulders'],
  ['arnold_press', 'Arnold press', 'shoulders'],
  ['lateral_raise', 'Lateral raise', 'shoulders'],
  ['front_raise', 'Front raise', 'shoulders'],
  ['rear_delt_fly', 'Rear delt fly', 'shoulders'],
  ['upright_row', 'Upright row', 'shoulders'],
  ['shrug', 'Shrug', 'shoulders'],
  // biceps
  ['barbell_curl', 'Barbell curl', 'biceps'],
  ['db_curl', 'Dumbbell curl', 'biceps'],
  ['hammer_curl', 'Hammer curl', 'biceps'],
  ['preacher_curl', 'Preacher curl', 'biceps'],
  ['cable_curl', 'Cable curl', 'biceps'],
  // triceps
  ['tricep_pushdown', 'Triceps pushdown', 'triceps'],
  ['skull_crusher', 'Skull crusher', 'triceps'],
  ['overhead_tricep_ext', 'Overhead triceps extension', 'triceps'],
  ['close_grip_bench', 'Close-grip bench press', 'triceps'],
  ['bench_dip', 'Bench dip', 'triceps'],
  // legs
  ['back_squat', 'Squat (barbell)', 'legs'],
  ['front_squat', 'Front squat', 'legs'],
  ['goblet_squat', 'Goblet squat', 'legs'],
  ['leg_press', 'Leg press', 'legs'],
  ['lunge', 'Lunge', 'legs'],
  ['bulgarian_split_squat', 'Bulgarian split squat', 'legs'],
  ['romanian_deadlift', 'Romanian deadlift', 'legs'],
  ['leg_extension', 'Leg extension', 'legs'],
  ['leg_curl', 'Leg curl', 'legs'],
  ['calf_raise', 'Calf raise', 'legs'],
  ['bodyweight_squat', 'Bodyweight squat', 'legs'],
  // glutes
  ['hip_thrust', 'Hip thrust', 'glutes'],
  ['glute_bridge', 'Glute bridge', 'glutes'],
  ['cable_kickback', 'Cable kickback', 'glutes'],
  ['hip_abduction', 'Hip abduction (machine)', 'glutes'],
  ['step_up', 'Step-up', 'glutes'],
  // core
  ['plank', 'Plank', 'core'],
  ['crunch', 'Crunch', 'core'],
  ['hanging_leg_raise', 'Hanging leg raise', 'core'],
  ['russian_twist', 'Russian twist', 'core'],
  ['cable_crunch', 'Cable crunch', 'core'],
  ['ab_wheel', 'Ab wheel rollout', 'core'],
  ['mountain_climber', 'Mountain climber', 'core'],
  // full body
  ['clean_and_press', 'Clean and press', 'full_body'],
  ['kettlebell_swing', 'Kettlebell swing', 'full_body'],
  ['burpee', 'Burpee', 'full_body'],
  ['thruster', 'Thruster', 'full_body'],
  ['farmers_walk', "Farmer's walk", 'full_body'],
  ['surya_namaskar', 'Surya namaskar', 'full_body'],
];

export const SEED_CARDIO: readonly SeedCardio[] = [
  ['walking', 'Walking', 'walking'],
  ['running', 'Running', 'running'],
  ['treadmill', 'Treadmill', 'running'],
  ['cycling', 'Cycling', 'cycling'],
  ['stationary_bike', 'Stationary bike', 'cycling'],
  ['swimming', 'Swimming', 'swimming'],
  ['rowing', 'Rowing machine', 'rowing'],
  ['elliptical', 'Elliptical', 'elliptical'],
  ['hiking', 'Hiking', 'hiking'],
  ['stair_climber', 'Stair climber', 'stair_climber'],
  ['jump_rope', 'Jump rope', 'jump_rope'],
  ['hiit', 'HIIT', 'hiit'],
  ['yoga', 'Yoga', 'yoga'],
  ['badminton', 'Badminton', 'sports'],
  ['cricket', 'Cricket', 'sports'],
  ['football', 'Football', 'sports'],
  ['dance', 'Dance', 'other'],
  ['other_cardio', 'Other cardio', 'other'],
];
