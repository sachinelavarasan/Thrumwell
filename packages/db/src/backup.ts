/**
 * Portable, versioned JSON backup of everything the user created (plan §17).
 *
 * - Bundled seed data (foods, exercises, seed versions) is never exported:
 *   every install has it. User-created foods/exercises are.
 * - Restore never silently replaces a record. "merge" only adds rows whose
 *   key is new; "replace" is an explicit, separate choice that wipes the
 *   user's data first. Either way it runs in one transaction.
 * - Device-specific settings (Health Connect link, sync time) are not carried
 *   across: permissions don't move with a backup.
 */
import { and, eq, getTableColumns, ne, sql, type SQL } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import type { Db } from './client.js';
import {
  activityLogs,
  aiAnalysisHistory,
  appSettings,
  bodyMeasurements,
  bodyweightEntries,
  dailySummaries,
  exercises,
  foodFavorites,
  foodItems,
  foodLogItems,
  foodLogs,
  foodProducts,
  goals,
  healthSyncRecords,
  mealTemplates,
  profiles,
  reminders,
  targetHistory,
  waterLogs,
  workoutRoutes,
  workoutRoutines,
  workoutSets,
  workouts,
} from './schema.js';
import { LIVE_WORKOUT_KEY } from './repositories/routines.js';
import { startTargetHistory } from './repositories/targets.js';

export const BACKUP_FORMAT = 'thrumwell-backup';
export const BACKUP_VERSION = 1;

type Row = Record<string, unknown>;

interface TableSpec {
  table: SQLiteTable;
  /** Which rows belong to the user (default: all). */
  owned?: () => SQL | undefined;
  /** Rows that describe "who / how", kept from the device on a merge. */
  identity?: boolean;
  /** Primary-key column (JS name). */
  key: string;
}

/** Device-only settings: never exported, never restored. */
const DEVICE_SETTINGS = ['healthConnectEnabled', 'healthLastSyncAt', 'lastBackupAt', 'alarmTipSeen'];

/** Insert order respects foreign keys; deletes run in reverse. */
const TABLES = {
  profiles: { table: profiles, key: 'id', identity: true },
  goals: { table: goals, key: 'id', identity: true },
  target_history: { table: targetHistory, key: 'localDate', identity: true },
  app_settings: {
    table: appSettings,
    key: 'key',
    identity: true,
    owned: () => and(sql`substr(${appSettings.key}, 1, 2) <> '__'`, ...DEVICE_SETTINGS.map((k) => ne(appSettings.key, k))),
  },
  reminders: { table: reminders, key: 'kind', identity: true },
  food_items: { table: foodItems, key: 'id', owned: () => ne(foodItems.source, 'seed') },
  food_products: { table: foodProducts, key: 'id' },
  ai_analysis_history: { table: aiAnalysisHistory, key: 'id' },
  food_logs: { table: foodLogs, key: 'id' },
  food_log_items: { table: foodLogItems, key: 'id' },
  food_favorites: { table: foodFavorites, key: 'id' },
  meal_templates: { table: mealTemplates, key: 'id' },
  exercises: { table: exercises, key: 'id', owned: () => eq(exercises.isCustom, true) },
  workout_routines: { table: workoutRoutines, key: 'id' },
  workouts: { table: workouts, key: 'id' },
  workout_sets: { table: workoutSets, key: 'id' },
  workout_routes: { table: workoutRoutes, key: 'workoutId' },
  activity_logs: { table: activityLogs, key: 'id' },
  bodyweight_entries: { table: bodyweightEntries, key: 'id' },
  body_measurements: { table: bodyMeasurements, key: 'id' },
  water_logs: { table: waterLogs, key: 'id' },
  health_sync_records: { table: healthSyncRecords, key: 'id' },
} satisfies Record<string, TableSpec>;

export type BackupTable = keyof typeof TABLES;
export const BACKUP_TABLES = Object.keys(TABLES) as BackupTable[];

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: number;
  appVersion?: string;
  tables: Partial<Record<BackupTable, Row[]>>;
  /** Optional photos: file name → base64 JPEG. Rows refer to them as `photo:<name>`. */
  photos?: Record<string, string>;
}

const spec = (name: BackupTable): TableSpec => TABLES[name];

function ownedRows(db: Db, name: BackupTable): Row[] {
  const s = spec(name);
  const where = s.owned?.();
  const q = db.select().from(s.table);
  return (where ? q.where(where) : q).all() as Row[];
}

/** Snapshot every user-owned row. */
export function createBackup(db: Db, meta: { schemaVersion: number; exportedAt?: number; appVersion?: string }): Backup {
  const tables: Backup['tables'] = {};
  for (const name of BACKUP_TABLES) tables[name] = ownedRows(db, name);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: meta.schemaVersion,
    exportedAt: meta.exportedAt ?? Date.now(),
    ...(meta.appVersion ? { appVersion: meta.appVersion } : {}),
    tables,
  };
}

export type ParseError = 'not_json' | 'not_backup' | 'newer_version' | 'invalid';
export type ParseResult = { ok: true; backup: Backup } | { ok: false; error: ParseError; message: string };

const fail = (error: ParseError, message: string): ParseResult => ({ ok: false, error, message });
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validate the envelope and versions. Unknown tables are dropped. */
export function parseBackup(input: string | unknown, currentSchemaVersion: number): ParseResult {
  let data: unknown = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return fail('not_json', 'This file isn’t a Thrumwell backup.');
    }
  }
  if (!isObj(data) || data.format !== BACKUP_FORMAT) return fail('not_backup', 'This file isn’t a Thrumwell backup.');
  if (typeof data.version !== 'number' || typeof data.schemaVersion !== 'number' || typeof data.exportedAt !== 'number') {
    return fail('invalid', 'The backup is damaged or incomplete.');
  }
  if (data.version > BACKUP_VERSION || data.schemaVersion > currentSchemaVersion) {
    return fail('newer_version', 'This backup was made by a newer version of Thrumwell. Update the app, then try again.');
  }
  if (!isObj(data.tables)) return fail('invalid', 'The backup is damaged or incomplete.');
  const tables: Backup['tables'] = {};
  for (const name of BACKUP_TABLES) {
    const rows = data.tables[name];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || !rows.every(isObj)) return fail('invalid', 'The backup is damaged or incomplete.');
    tables[name] = rows as Row[];
  }
  const photos = isObj(data.photos) ? (data.photos as Record<string, string>) : undefined;
  return {
    ok: true,
    backup: {
      format: BACKUP_FORMAT,
      version: data.version,
      schemaVersion: data.schemaVersion,
      exportedAt: data.exportedAt,
      ...(typeof data.appVersion === 'string' ? { appVersion: data.appVersion } : {}),
      tables,
      ...(photos ? { photos } : {}),
    },
  };
}

function exists(db: Db, name: BackupTable, keyValue: unknown): boolean {
  const s = spec(name);
  const col = getTableColumns(s.table)[s.key]!;
  return db.select({ k: col }).from(s.table).where(eq(col, keyValue as never)).limit(1).all().length > 0;
}

const hasProfile = (db: Db) => db.select({ id: profiles.id }).from(profiles).limit(1).all().length > 0;

export type RestoreMode = 'merge' | 'replace';

export interface TablePreview {
  table: BackupTable;
  total: number;
  /** Rows a merge would add (key not on this device). */
  incoming: number;
}

export interface RestorePreview {
  exportedAt: number;
  appVersion?: string;
  profileName: string | null;
  firstDate: string | null;
  lastDate: string | null;
  tables: TablePreview[];
  photos: number;
  /** A merge keeps this device's profile, goal and preferences. */
  keepsDeviceProfile: boolean;
}

/** What a restore would do — shown before the user confirms. Read-only. */
export function previewRestore(db: Db, backup: Backup): RestorePreview {
  const keep = hasProfile(db);
  const tables: TablePreview[] = [];
  for (const name of BACKUP_TABLES) {
    const rows = backup.tables[name] ?? [];
    if (rows.length === 0) continue;
    const s = spec(name);
    const incoming = keep && s.identity ? 0 : rows.filter((r) => !exists(db, name, r[s.key])).length;
    tables.push({ table: name, total: rows.length, incoming });
  }
  const dates = (backup.tables.food_logs ?? [])
    .concat(backup.tables.workouts ?? [], backup.tables.bodyweight_entries ?? [])
    .map((r) => r.localDate)
    .filter((d): d is string => typeof d === 'string')
    .sort();
  const profile = backup.tables.profiles?.[0];
  return {
    exportedAt: backup.exportedAt,
    ...(backup.appVersion ? { appVersion: backup.appVersion } : {}),
    profileName: typeof profile?.name === 'string' ? profile.name : null,
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
    tables,
    photos: Object.keys(backup.photos ?? {}).length,
    keepsDeviceProfile: keep,
  };
}

export interface RestoreResult {
  mode: RestoreMode;
  added: number;
  /** Already on the device (same record or a unique duplicate): kept as is. */
  kept: number;
  /** Rows that couldn't be inserted (e.g. reference to something missing). */
  failed: number;
  byTable: Partial<Record<BackupTable, { added: number; kept: number; failed: number }>>;
}

function deleteOwned(db: Db, name: BackupTable): void {
  const s = spec(name);
  const where = s.owned?.();
  const q = db.delete(s.table);
  (where ? q.where(where) : q).run();
}

/** Remove everything the user created (seed data and seed versions stay). */
export function wipeUserData(db: Db): void {
  db.transaction((tx) => {
    for (const name of [...BACKUP_TABLES].reverse()) deleteOwned(tx, name);
    // Device-only settings and the derived rollup go too.
    tx.delete(appSettings)
      .where(sql`${appSettings.key} IN (${sql.join([...DEVICE_SETTINGS, LIVE_WORKOUT_KEY].map((k) => sql`${k}`), sql`, `)})`)
      .run();
    tx.delete(dailySummaries).run();
  });
}

/**
 * Apply a backup. "merge": add only records whose key is new (this device's
 * profile/goal/preferences win if it has them). "replace": wipe the user's
 * data, then add everything. All-or-nothing on unexpected errors.
 */
export function restoreBackup(db: Db, backup: Backup, mode: RestoreMode): RestoreResult {
  const result: RestoreResult = { mode, added: 0, kept: 0, failed: 0, byTable: {} };
  db.transaction((tx) => {
    if (mode === 'replace') wipeUserData(tx);
    const keepIdentity = mode === 'merge' && hasProfile(tx);
    for (const name of BACKUP_TABLES) {
      const rows = backup.tables[name] ?? [];
      if (rows.length === 0) continue;
      const s = spec(name);
      const columns = Object.keys(getTableColumns(s.table));
      const t = { added: 0, kept: 0, failed: 0 };
      for (const raw of rows) {
        if (name === 'app_settings' && (String(raw.key).startsWith('__') || DEVICE_SETTINGS.includes(String(raw.key)))) continue;
        if (keepIdentity && s.identity) {
          t.kept += 1;
          continue;
        }
        const row = Object.fromEntries(columns.filter((c) => raw[c] !== undefined).map((c) => [c, raw[c]]));
        if (exists(tx, name, row[s.key])) {
          t.kept += 1;
          continue;
        }
        try {
          tx.insert(s.table).values(row).onConflictDoNothing().run();
          if (exists(tx, name, row[s.key])) t.added += 1;
          else t.kept += 1; // a unique duplicate (same day/kind, same name…)
        } catch {
          t.failed += 1;
        }
      }
      result.byTable[name] = t;
      result.added += t.added;
      result.kept += t.kept;
      result.failed += t.failed;
    }
    startTargetHistory(tx); // older backups have none
  });
  return result;
}

// ───────────────────────────── photo references ─────────────────────────────

/** Every photo path the database points at (meal logs + AI analyses). */
export function photoPaths(db: Db): string[] {
  const out = new Set<string>();
  for (const r of db.select({ p: foodLogs.photoPath, t: foodLogs.thumbPath }).from(foodLogs).all()) {
    if (r.p) out.add(r.p);
    if (r.t) out.add(r.t);
  }
  for (const r of db.select({ p: aiAnalysisHistory.photoPath }).from(aiAnalysisHistory).all()) if (r.p) out.add(r.p);
  return [...out];
}

/** Drop links to photos that no longer exist, so screens don't show broken images. Returns rows changed. */
export function forgetPhotoPaths(db: Db, paths: readonly string[]): number {
  if (paths.length === 0) return 0;
  const gone = new Set(paths);
  let changed = 0;
  db.transaction((tx) => {
    for (const r of tx.select({ id: foodLogs.id, p: foodLogs.photoPath, t: foodLogs.thumbPath }).from(foodLogs).all()) {
      const p = r.p && gone.has(r.p) ? null : r.p;
      const t = r.t && gone.has(r.t) ? null : r.t;
      if (p !== r.p || t !== r.t) {
        tx.update(foodLogs).set({ photoPath: p, thumbPath: t }).where(eq(foodLogs.id, r.id)).run();
        changed += 1;
      }
    }
    for (const r of tx.select({ id: aiAnalysisHistory.id, p: aiAnalysisHistory.photoPath }).from(aiAnalysisHistory).all()) {
      if (r.p && gone.has(r.p)) {
        tx.update(aiAnalysisHistory).set({ photoPath: null }).where(eq(aiAnalysisHistory.id, r.id)).run();
        changed += 1;
      }
    }
  });
  return changed;
}
