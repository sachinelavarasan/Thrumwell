import type { Db } from '../client.js';
import { createActivityRepository } from './activity.js';
import { createAiHistoryRepository } from './ai-history.js';
import { createBodyRepository } from './body.js';
import { createDiaryRepository } from './diary.js';
import { createExerciseRepository } from './exercises.js';
import { createFoodRepository } from './foods.js';
import { createHealthRepository } from './health.js';
import { createProductRepository } from './products.js';
import { createProfileRepository } from './profile.js';
import { createReminderRepository } from './reminders.js';
import { createReportRepository } from './reports.js';
import { createRoutineRepository } from './routines.js';
import { createSettingsRepository } from './settings.js';
import { createTargetRepository } from './targets.js';
import { createTemplateRepository } from './templates.js';
import { createWaterRepository } from './water.js';
import { createWorkoutRepository } from './workouts.js';

export * from './activity.js';
export * from './ai-history.js';
export * from './body.js';
export * from './diary.js';
export * from './exercises.js';
export * from './foods.js';
export * from './health.js';
export * from './products.js';
export * from './profile.js';
export * from './reminders.js';
export * from './reports.js';
export * from './routines.js';
export * from './settings.js';
export * from './targets.js';
export * from './templates.js';
export * from './water.js';
export * from './workouts.js';

/** Every repository over one database — what the app and UI tests consume. */
export function createRepositories(db: Db) {
  const diary = createDiaryRepository(db);
  return {
    settings: createSettingsRepository(db),
    profile: createProfileRepository(db),
    targets: createTargetRepository(db),
    foods: createFoodRepository(db),
    diary,
    templates: createTemplateRepository(db, diary),
    body: createBodyRepository(db),
    activity: createActivityRepository(db),
    products: createProductRepository(db),
    aiHistory: createAiHistoryRepository(db),
    exercises: createExerciseRepository(db),
    workouts: createWorkoutRepository(db),
    routines: createRoutineRepository(db),
    reports: createReportRepository(db),
    reminders: createReminderRepository(db),
    health: createHealthRepository(db),
    water: createWaterRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
