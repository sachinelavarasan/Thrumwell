import { eq } from 'drizzle-orm';
import type { FoodWeightUnit } from '@thrumwell/nutrition-core';
import type { Db } from '../client.js';
import { appSettings } from '../schema.js';
import { recordTargets, TARGET_SETTINGS } from './targets.js';

export type ThemePreference = 'system' | 'light' | 'dark';
export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'in';

export interface AppSettings {
  theme: ThemePreference;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
  /** How food amounts are entered and shown; stored amounts are always grams. */
  foodUnit: FoodWeightUnit;
  /** 1 = Monday (ISO), 0 = Sunday. */
  weekStartsOn: 0 | 1;
  /** Used for calorie-burn estimates when no weigh-in or goal weight exists. */
  defaultBodyweightKg: number;
  /** No longer used: the gateway is built into the app. Kept because older backups contain it. */
  aiGatewayUrl: string;
  /** User turned on Health Connect import (Android). Sync stops when false. */
  healthConnectEnabled: boolean;
  /** Epoch ms of the last successful Health Connect sync (0 = never). */
  healthLastSyncAt: number;
  /** Daily steps goal chosen by the user; 0 = no goal (nothing is assumed). */
  dailyStepsGoal: number;
  /** Daily water goal in ml chosen by the user; 0 = no goal (nothing is assumed). */
  dailyWaterGoalMl: number;
  /** Daily distance goal in km chosen by the user; 0 = no goal. */
  dailyDistanceGoalKm: number;
  /** Daily active-energy goal in kcal chosen by the user; 0 = no goal. Never part of the food budget. */
  dailyActiveKcalGoal: number;
  /** Use separate workout-day and rest-day targets (needs `trainingDays`). */
  matchWorkoutDays: boolean;
  /** Weekdays the user plans to train, 0 = Sunday … 6 = Saturday, ascending. */
  trainingDays: readonly number[];
  /** Epoch ms of the last backup saved from this phone (0 = never). Not carried by backups. */
  lastBackupAt: number;
  /** The tip about on-time rest alerts was answered. About this phone, so not carried by backups. */
  alarmTipSeen: boolean;
}

export const STEPS_GOAL_MIN = 1000;
export const STEPS_GOAL_MAX = 100000;
export const WATER_GOAL_MIN_ML = 500;
export const WATER_GOAL_MAX_ML = 10000;
export const DISTANCE_GOAL_MIN_KM = 0.5;
export const DISTANCE_GOAL_MAX_KM = 100;
export const ACTIVE_KCAL_GOAL_MIN = 50;
export const ACTIVE_KCAL_GOAL_MAX = 5000;

export type SettingKey = keyof AppSettings;

export const DEFAULT_SETTINGS: Readonly<AppSettings> = {
  theme: 'system',
  weightUnit: 'kg',
  heightUnit: 'cm',
  foodUnit: 'g',
  weekStartsOn: 1,
  defaultBodyweightKg: 70,
  aiGatewayUrl: '',
  healthConnectEnabled: false,
  healthLastSyncAt: 0,
  dailyStepsGoal: 0,
  dailyWaterGoalMl: 0,
  dailyDistanceGoalKm: 0,
  dailyActiveKcalGoal: 0,
  matchWorkoutDays: false,
  trainingDays: [],
  lastBackupAt: 0,
  alarmTipSeen: false,
};

const oneOf =
  <T extends string | number>(...allowed: T[]) =>
  (v: unknown): v is T =>
    allowed.includes(v as T);

const VALIDATORS: { [K in SettingKey]: (v: unknown) => v is AppSettings[K] } = {
  theme: oneOf<ThemePreference>('system', 'light', 'dark'),
  weightUnit: oneOf<WeightUnit>('kg', 'lb'),
  heightUnit: oneOf<HeightUnit>('cm', 'in'),
  foodUnit: oneOf<FoodWeightUnit>('g', 'oz'),
  weekStartsOn: oneOf<0 | 1>(0, 1),
  defaultBodyweightKg: (v): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 25 && v <= 350,
  aiGatewayUrl: (v): v is string => typeof v === 'string' && (v === '' || /^https?:\/\/\S+$/.test(v)) && v.length <= 300,
  healthConnectEnabled: (v): v is boolean => typeof v === 'boolean',
  healthLastSyncAt: (v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0,
  dailyStepsGoal: (v): v is number =>
    Number.isInteger(v) && (v === 0 || ((v as number) >= STEPS_GOAL_MIN && (v as number) <= STEPS_GOAL_MAX)),
  dailyWaterGoalMl: (v): v is number =>
    Number.isInteger(v) && (v === 0 || ((v as number) >= WATER_GOAL_MIN_ML && (v as number) <= WATER_GOAL_MAX_ML)),
  dailyDistanceGoalKm: (v): v is number =>
    typeof v === 'number' && Number.isFinite(v) && (v === 0 || (v >= DISTANCE_GOAL_MIN_KM && v <= DISTANCE_GOAL_MAX_KM)),
  dailyActiveKcalGoal: (v): v is number =>
    Number.isInteger(v) && (v === 0 || ((v as number) >= ACTIVE_KCAL_GOAL_MIN && (v as number) <= ACTIVE_KCAL_GOAL_MAX)),
  matchWorkoutDays: (v): v is boolean => typeof v === 'boolean',
  trainingDays: (v): v is readonly number[] =>
    Array.isArray(v) && v.every((d, i) => Number.isInteger(d) && d >= 0 && d <= 6 && (i === 0 || d > v[i - 1])),
  lastBackupAt: (v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0,
  alarmTipSeen: (v): v is boolean => typeof v === 'boolean',
};

function parse<K extends SettingKey>(key: K, raw: string | undefined): AppSettings[K] {
  if (raw === undefined) return DEFAULT_SETTINGS[key];
  try {
    const value: unknown = JSON.parse(raw);
    return VALIDATORS[key](value) ? value : DEFAULT_SETTINGS[key];
  } catch {
    return DEFAULT_SETTINGS[key];
  }
}

/** Typed key/value settings. Missing or corrupt values fall back to defaults. */
export function createSettingsRepository(db: Db) {
  return {
    get<K extends SettingKey>(key: K): AppSettings[K] {
      const row = db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, key))
        .get();
      return parse(key, row?.value);
    },

    getAll(): AppSettings {
      const rows = db.select().from(appSettings).all();
      const byKey = new Map(rows.map((r) => [r.key, r.value]));
      const out = { ...DEFAULT_SETTINGS };
      for (const key of Object.keys(DEFAULT_SETTINGS) as SettingKey[]) {
        (out as Record<SettingKey, unknown>)[key] = parse(key, byKey.get(key));
      }
      return out;
    },

    set<K extends SettingKey>(key: K, value: AppSettings[K]): void {
      if (!VALIDATORS[key](value)) {
        throw new Error(`Invalid value for setting "${key}"`);
      }
      const json = JSON.stringify(value);
      const now = Date.now();
      db.transaction((tx) => {
        tx.insert(appSettings)
          .values({ key, value: json, updatedAt: now })
          .onConflictDoUpdate({
            target: appSettings.key,
            set: { value: json, updatedAt: now },
          })
          .run();
        if (TARGET_SETTINGS.some((k) => k === key)) recordTargets(tx, now);
      });
    },
  };
}

export type SettingsRepository = ReturnType<typeof createSettingsRepository>;
