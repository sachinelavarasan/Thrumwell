/**
 * Thrumwell local database schema (SQLite, Drizzle).
 *
 * Conventions — see docs/2.0/02-architecture.md §2:
 *  - ids are text UUIDs; timestamps are integer epoch ms (UTC);
 *  - every daily record carries `local_date` ('YYYY-MM-DD', device-local);
 *  - calories are integers, grams are REAL rounded to 0.1 on write;
 *  - enums are text columns typed by the unions below.
 */
import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import type { ActivityLevel, GoalType, Sex } from '@thrumwell/nutrition-core';

// ───────────────────────────── enums ─────────────────────────────

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type TargetsSource = 'suggested' | 'custom';
export type Verification = 'verified' | 'estimated' | 'user';
export type FoodSource = 'seed' | 'user' | 'ai' | 'off';
export type FoodLogSource = 'manual' | 'ai' | 'barcode' | 'template' | 'repeat';
export type ExerciseCategory =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'legs'
  | 'glutes'
  | 'core'
  | 'full_body'
  | 'cardio';
export type ExerciseKind = 'strength' | 'cardio';
export type WorkoutType = 'strength' | 'cardio' | 'other';
export type CardioIntensity = 'light' | 'moderate' | 'vigorous';
/** `tracked`: measured live with GPS in the app (read-only, like imports). */
export type RecordSource = 'manual' | 'tracked' | 'healthkit' | 'health_connect';
export type ActivityKind = 'steps' | 'distance_km' | 'active_kcal';
export type ReminderKind = 'meals' | 'weigh_in' | 'water' | 'workout';
export type AiAnalysisKind = 'photo' | 'item';
export type AiAnalysisStatus = 'ok' | 'no_food' | 'error';
export type HealthPlatform = 'healthkit' | 'health_connect';

// ──────────────────────────── helpers ────────────────────────────

const id = () => text('id').primaryKey();
const createdAt = () =>
  integer('created_at', { mode: 'number' })
    .notNull()
    .default(sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER))`);
const updatedAt = () =>
  integer('updated_at', { mode: 'number' })
    .notNull()
    .default(sql`(CAST(unixepoch('subsec') * 1000 AS INTEGER))`);
const bool = (name: string) => integer(name, { mode: 'boolean' });

/** Per-100 g nutrition columns shared by food items and barcode products. */
const per100g = () => ({
  kcalPer100g: real('kcal_100g').notNull(),
  proteinPer100g: real('protein_100g').notNull(),
  carbsPer100g: real('carbs_100g').notNull(),
  fatPer100g: real('fat_100g').notNull(),
  fiberPer100g: real('fiber_100g').notNull().default(0),
  sugarPer100g: real('sugar_100g'),
  sodiumMgPer100g: real('sodium_mg_100g'),
});

// ─────────────────────────── profile ───────────────────────────

export const profiles = sqliteTable('profiles', {
  id: id(),
  name: text('name').notNull().default(''),
  sex: text('sex').$type<Sex>().notNull(),
  birthYear: integer('birth_year').notNull(),
  heightCm: real('height_cm').notNull(),
  activityLevel: text('activity_level').$type<ActivityLevel>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const goals = sqliteTable(
  'goals',
  {
    id: id(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    goalType: text('goal_type').$type<GoalType>().notNull(),
    startWeightKg: real('start_weight_kg'),
    targetWeightKg: real('target_weight_kg'),
    calorieTarget: integer('calorie_target').notNull(),
    proteinTargetG: integer('protein_target_g').notNull(),
    carbsTargetG: integer('carbs_target_g').notNull(),
    fatTargetG: integer('fat_target_g').notNull(),
    fiberTargetG: integer('fiber_target_g').notNull(),
    targetsSource: text('targets_source').$type<TargetsSource>().notNull(),
    bmrKcal: integer('bmr_kcal'),
    tdeeKcal: integer('tdee_kcal'),
    startedAt: integer('started_at', { mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('goals_profile_uq').on(t.profileId)],
);

/**
 * The targets in effect from `localDate` until the next row: one row per day
 * they changed (the last change of that day wins). Days before the first row
 * have no known target.
 */
export const targetHistory = sqliteTable('target_history', {
  localDate: text('local_date').primaryKey(),
  calorieTarget: integer('calorie_target').notNull(),
  proteinTargetG: integer('protein_target_g').notNull(),
  carbsTargetG: integer('carbs_target_g').notNull(),
  fatTargetG: integer('fat_target_g').notNull(),
  fiberTargetG: integer('fiber_target_g').notNull(),
  tdeeKcal: integer('tdee_kcal'),
  /** Workout / rest day settings at the time: they change a day's target too. */
  matchWorkoutDays: bool('match_workout_days').notNull().default(false),
  trainingDays: text('training_days', { mode: 'json' }).$type<number[]>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ──────────────────────────── food ─────────────────────────────

export const foodCategories = sqliteTable('food_categories', {
  id: id(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const foodItems = sqliteTable(
  'food_items',
  {
    id: id(),
    name: text('name').notNull(),
    /** Alternative / localized names, space-separated lower-case, for search. */
    altNames: text('alt_names').notNull().default(''),
    categoryId: text('category_id').references(() => foodCategories.id, {
      onDelete: 'set null',
    }),
    servingUnit: text('serving_unit').notNull().default('g'),
    servingGrams: real('serving_grams').notNull().default(100),
    ...per100g(),
    source: text('source').$type<FoodSource>().notNull(),
    verification: text('verification').$type<Verification>().notNull(),
    isCustom: bool('is_custom').notNull().default(false),
    archived: bool('archived').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('food_items_name_idx').on(t.name),
    index('food_items_category_idx').on(t.categoryId),
  ],
);

export const foodProducts = sqliteTable('food_products', {
  id: id(),
  barcode: text('barcode').notNull().unique(),
  name: text('name').notNull(),
  brand: text('brand'),
  servingGrams: real('serving_grams'),
  ...per100g(),
  imageUrl: text('image_url'),
  source: text('source').$type<FoodSource>().notNull(),
  fetchedAt: integer('fetched_at', { mode: 'number' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const aiAnalysisHistory = sqliteTable(
  'ai_analysis_history',
  {
    id: id(),
    kind: text('kind').$type<AiAnalysisKind>().notNull(),
    status: text('status').$type<AiAnalysisStatus>().notNull(),
    model: text('model'),
    hintText: text('hint_text'),
    responseJson: text('response_json'),
    error: text('error'),
    latencyMs: integer('latency_ms'),
    photoPath: text('photo_path'),
    createdAt: createdAt(),
  },
  (t) => [index('ai_history_created_idx').on(t.createdAt)],
);

export const foodLogs = sqliteTable(
  'food_logs',
  {
    id: id(),
    localDate: text('local_date').notNull(),
    eatenAt: integer('eaten_at', { mode: 'number' }).notNull(),
    mealType: text('meal_type').$type<MealType>().notNull(),
    source: text('source').$type<FoodLogSource>().notNull(),
    photoPath: text('photo_path'),
    thumbPath: text('thumb_path'),
    note: text('note'),
    aiAnalysisId: text('ai_analysis_id').references(() => aiAnalysisHistory.id, {
      onDelete: 'set null',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('food_logs_date_idx').on(t.localDate, t.mealType),
    index('food_logs_eaten_idx').on(t.eatenAt),
  ],
);

export const foodLogItems = sqliteTable(
  'food_log_items',
  {
    id: id(),
    foodLogId: text('food_log_id')
      .notNull()
      .references(() => foodLogs.id, { onDelete: 'cascade' }),
    foodItemId: text('food_item_id').references(() => foodItems.id, {
      onDelete: 'set null',
    }),
    productId: text('product_id').references(() => foodProducts.id, {
      onDelete: 'set null',
    }),
    name: text('name').notNull(),
    quantity: real('quantity').notNull(),
    unit: text('unit').notNull().default('g'),
    grams: real('grams').notNull(),
    calories: integer('calories').notNull(),
    proteinG: real('protein_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fatG: real('fat_g').notNull(),
    fiberG: real('fiber_g').notNull().default(0),
    confidence: real('confidence'),
    verification: text('verification').$type<Verification>().notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    index('food_log_items_log_idx').on(t.foodLogId),
    index('food_log_items_food_idx').on(t.foodItemId),
  ],
);

export const foodFavorites = sqliteTable(
  'food_favorites',
  {
    id: id(),
    foodItemId: text('food_item_id').references(() => foodItems.id, {
      onDelete: 'cascade',
    }),
    productId: text('product_id').references(() => foodProducts.id, {
      onDelete: 'cascade',
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('food_favorites_item_uq').on(t.foodItemId),
    uniqueIndex('food_favorites_product_uq').on(t.productId),
    check(
      'food_favorites_one_target',
      sql`(${t.foodItemId} IS NOT NULL) <> (${t.productId} IS NOT NULL)`,
    ),
  ],
);

export const mealTemplates = sqliteTable('meal_templates', {
  id: id(),
  name: text('name').notNull(),
  mealType: text('meal_type').$type<MealType>(),
  /** JSON array of item snapshots — validated with zod in the repository. */
  itemsJson: text('items_json').notNull(),
  servings: integer('servings').notNull().default(1),
  isFavorite: bool('is_favorite').notNull().default(false),
  lastUsedAt: integer('last_used_at', { mode: 'number' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// ────────────────────────── workouts ───────────────────────────

export const exercises = sqliteTable(
  'exercises',
  {
    id: id(),
    name: text('name').notNull(),
    category: text('category').$type<ExerciseCategory>().notNull(),
    kind: text('kind').$type<ExerciseKind>().notNull(),
    /** Key into nutrition-core MET_TABLE for cardio exercises. */
    metKey: text('met_key'),
    isCustom: bool('is_custom').notNull().default(false),
    archived: bool('archived').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('exercises_name_uq').on(t.name)],
);

export const workouts = sqliteTable(
  'workouts',
  {
    id: id(),
    localDate: text('local_date').notNull(),
    startedAt: integer('started_at', { mode: 'number' }).notNull(),
    type: text('type').$type<WorkoutType>().notNull(),
    title: text('title'),
    durationMin: integer('duration_min'),
    /** Always an estimate (MET-based) unless imported from a health platform. */
    estCalories: integer('est_calories').notNull().default(0),
    notes: text('notes'),
    source: text('source').$type<RecordSource>().notNull().default('manual'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('workouts_date_idx').on(t.localDate),
    index('workouts_started_idx').on(t.startedAt),
  ],
);

export const workoutSets = sqliteTable(
  'workout_sets',
  {
    id: id(),
    workoutId: text('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    setIndex: integer('set_index').notNull(),
    reps: integer('reps'),
    weightKg: real('weight_kg'),
    restSec: integer('rest_sec'),
    durationSec: integer('duration_sec'),
    distanceKm: real('distance_km'),
    intensity: text('intensity').$type<CardioIntensity>(),
    avgHeartRate: integer('avg_heart_rate'),
  },
  (t) => [
    index('workout_sets_workout_idx').on(t.workoutId, t.setIndex),
    index('workout_sets_exercise_idx').on(t.exerciseId),
  ],
);

/** One exercise of a routine. Ordered by its place in the list. */
export interface RoutineItem {
  exerciseId: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSec: number;
}

/** Plans to start workouts from. Workouts copy them and keep no link, so history never changes. */
export const workoutRoutines = sqliteTable('workout_routines', {
  id: id(),
  name: text('name').notNull(),
  items: text('items_json', { mode: 'json' }).$type<RoutineItem[]>().notNull(),
  lastUsedAt: integer('last_used_at', { mode: 'number' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const activityLogs = sqliteTable(
  'activity_logs',
  {
    id: id(),
    localDate: text('local_date').notNull(),
    kind: text('kind').$type<ActivityKind>().notNull(),
    value: real('value').notNull(),
    source: text('source').$type<RecordSource>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('activity_logs_day_kind_source_uq').on(
      t.localDate,
      t.kind,
      t.source,
    ),
  ],
);

// ──────────────────────────── body ─────────────────────────────

export const bodyweightEntries = sqliteTable(
  'bodyweight_entries',
  {
    id: id(),
    localDate: text('local_date').notNull(),
    measuredAt: integer('measured_at', { mode: 'number' }).notNull(),
    weightKg: real('weight_kg').notNull(),
    source: text('source').$type<RecordSource>().notNull().default('manual'),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    index('bodyweight_measured_idx').on(t.measuredAt),
    index('bodyweight_date_idx').on(t.localDate),
  ],
);

export const bodyMeasurements = sqliteTable(
  'body_measurements',
  {
    id: id(),
    localDate: text('local_date').notNull(),
    measuredAt: integer('measured_at', { mode: 'number' }).notNull(),
    waistCm: real('waist_cm'),
    hipCm: real('hip_cm'),
    chestCm: real('chest_cm'),
    armCm: real('arm_cm'),
    thighCm: real('thigh_cm'),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('body_measurements_measured_idx').on(t.measuredAt)],
);

/**
 * GPS route of a tracked walk or run (see route.ts for the encoding). One row
 * per workout, deleted with it. Stays on the device; included in backups.
 */
export const workoutRoutes = sqliteTable('workout_routes', {
  workoutId: text('workout_id')
    .primaryKey()
    .references(() => workouts.id, { onDelete: 'cascade' }),
  /** JSON segments of [lat, lon, secondsSinceStart]. */
  points: text('points').notNull(),
  pointCount: integer('point_count').notNull(),
  createdAt: createdAt(),
});

/** One drink. The day's total is the sum, so an undo removes exactly the last drink. */
export const waterLogs = sqliteTable(
  'water_logs',
  {
    id: id(),
    localDate: text('local_date').notNull(),
    loggedAt: integer('logged_at', { mode: 'number' }).notNull(),
    amountMl: integer('amount_ml').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('water_logs_date_idx').on(t.localDate)],
);

// ─────────────────────────── caches ────────────────────────────

/** Rebuildable per-day rollup. Never the source of truth. */
export const dailySummaries = sqliteTable('daily_summaries', {
  localDate: text('local_date').primaryKey(),
  caloriesIn: integer('calories_in').notNull().default(0),
  proteinG: real('protein_g').notNull().default(0),
  carbsG: real('carbs_g').notNull().default(0),
  fatG: real('fat_g').notNull().default(0),
  fiberG: real('fiber_g').notNull().default(0),
  caloriesOut: integer('calories_out').notNull().default(0),
  workoutMinutes: integer('workout_minutes').notNull().default(0),
  mealsCount: integer('meals_count').notNull().default(0),
  workoutsCount: integer('workouts_count').notNull().default(0),
  computedAt: integer('computed_at', { mode: 'number' }).notNull(),
});

// ────────────────────────── settings ───────────────────────────

export const reminders = sqliteTable('reminders', {
  kind: text('kind').$type<ReminderKind>().primaryKey(),
  enabled: bool('enabled').notNull().default(false),
  /** JSON array of 'HH:MM' local times. */
  timesJson: text('times_json').notNull().default('[]'),
  updatedAt: updatedAt(),
});

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  /** JSON-encoded value. */
  value: text('value').notNull(),
  updatedAt: updatedAt(),
});

export const healthSyncRecords = sqliteTable(
  'health_sync_records',
  {
    id: id(),
    platform: text('platform').$type<HealthPlatform>().notNull(),
    externalId: text('external_id').notNull(),
    recordType: text('record_type').notNull(),
    localTable: text('local_table').notNull(),
    localId: text('local_id').notNull(),
    syncedAt: integer('synced_at', { mode: 'number' }).notNull(),
  },
  (t) => [
    uniqueIndex('health_sync_external_uq').on(t.platform, t.externalId),
    index('health_sync_local_idx').on(t.localTable, t.localId),
  ],
);
