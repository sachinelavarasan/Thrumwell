/**
 * Device side of backup, restore, export and storage (plan §16–17).
 * Pure data work (what goes into a backup, how a restore merges) lives in
 * `@thrumwell/db`; this module deals with files, photos and the system pickers.
 */
import {
  createBackup,
  exportCsv,
  forgetPhotoPaths,
  parseBackup,
  photoPaths,
  restoreBackup,
  wipeUserData,
  type Backup,
  type Db,
  type ParseResult,
  type Repositories,
  type RestoreMode,
  type RestoreResult,
} from '@thrumwell/db';
import * as Crypto from 'expo-crypto';
import { Directory, File } from 'expo-file-system';
import { defaultDatabaseDirectory } from 'expo-sqlite';

import { getActiveDatabaseName, getActiveProfile, loadProfilesState } from '@/database/profiles';
import { getPhotoDir, PHOTO_DIR } from '@/lib/image';
import { setGatewayToken } from '@/services/ai/token';
import { syncReminders } from '@/services/notifications/reminders';

import { decryptBackup, encryptBackup, fromBase64, isEncryptedBackup, toBase64, type EncryptedBackup } from './envelope';

const PHOTO_REF = 'photo:';

export const photoDir = (profileId?: string) => getPhotoDir(profileId);

const fileName = (uri: string) => uri.split('/').pop() ?? uri;

// ───────────────────────────── storage ─────────────────────────────

export interface StorageUsage {
  databaseBytes: number;
  photoBytes: number;
  photoCount: number;
  /** Photo files no record points to. */
  orphanCount: number;
  orphanBytes: number;
  /** Records pointing to a photo that is gone. */
  missingCount: number;
}

function databaseFiles(): File[] {
  const dir = String(defaultDatabaseDirectory ?? '');
  const base = dir.startsWith('file:') ? dir : `file://${dir}`;
  const dbName = getActiveDatabaseName();
  return ['', '-wal', '-shm'].map((s) => new File(base, `${dbName}${s}`));
}

function photoFiles(): File[] {
  const dir = photoDir();
  if (!dir.exists) return [];
  return dir.list().filter((f): f is File => f instanceof File);
}

const sizeOf = (f: File) => (f.exists ? (f.size ?? 0) : 0);

export function storageUsage(db: Db): StorageUsage {
  const files = photoFiles();
  const referenced = new Set(photoPaths(db).map(fileName));
  const orphans = files.filter((f) => !referenced.has(f.name));
  const present = new Set(files.map((f) => f.name));
  return {
    databaseBytes: databaseFiles().reduce((a, f) => a + sizeOf(f), 0),
    photoBytes: files.reduce((a, f) => a + sizeOf(f), 0),
    photoCount: files.length,
    orphanCount: orphans.length,
    orphanBytes: orphans.reduce((a, f) => a + sizeOf(f), 0),
    missingCount: photoPaths(db).filter((p) => p.includes(`/${PHOTO_DIR}`) && !present.has(fileName(p))).length,
  };
}

/** Delete photo files nothing points to, and forget links to photos that are gone. */
export function cleanUpPhotos(db: Db): { deleted: number; freedBytes: number; fixedLinks: number } {
  const files = photoFiles();
  const referenced = new Set(photoPaths(db).map(fileName));
  let deleted = 0;
  let freedBytes = 0;
  for (const f of files) {
    if (referenced.has(f.name)) continue;
    freedBytes += sizeOf(f);
    f.delete();
    deleted += 1;
  }
  const present = new Set(photoFiles().map((f) => f.name));
  const missing = photoPaths(db).filter((p) => !p.startsWith('http') && !present.has(fileName(p)));
  return { deleted, freedBytes, fixedLinks: forgetPhotoPaths(db, missing) };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

// ───────────────────────────── backup ─────────────────────────────

const PHOTO_COLUMNS = { food_logs: ['photoPath', 'thumbPath'], ai_analysis_history: ['photoPath'] } as const;

/**
 * Photo paths are device-specific. With photos: rows refer to `photo:<file>`
 * and the JPEGs ride along as base64. Without: links are dropped.
 */
function packPhotos(backup: Backup, include: boolean): void {
  const photos: Record<string, string> = {};
  for (const [table, cols] of Object.entries(PHOTO_COLUMNS) as [keyof typeof PHOTO_COLUMNS, readonly string[]][]) {
    for (const row of backup.tables[table] ?? []) {
      for (const col of cols) {
        const uri = row[col];
        if (typeof uri !== 'string' || !uri) continue;
        const f = new File(uri);
        if (include && f.exists) {
          photos[f.name] ??= toBase64(f.bytesSync());
          row[col] = `${PHOTO_REF}${f.name}`;
        } else {
          row[col] = null;
        }
      }
    }
  }
  if (include && Object.keys(photos).length > 0) backup.photos = photos;
}

export interface BackupOptions {
  includePhotos: boolean;
  /** Encrypt with this passphrase when set. */
  passphrase?: string;
  appVersion?: string;
}

export function backupFileName(now = new Date(), encrypted = false, profileName = getActiveProfile().name): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
  const slug = profileName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'account';
  return `thrumwell-backup-${slug}-${stamp}${encrypted ? '.encrypted' : ''}.json`;
}

export function buildBackupText(db: Db, schemaVersion: number, opts: BackupOptions): string {
  const backup = createBackup(db, { schemaVersion, ...(opts.appVersion ? { appVersion: opts.appVersion } : {}) });
  packPhotos(backup, opts.includePhotos);
  const json = JSON.stringify(backup);
  if (!opts.passphrase) return json;
  return JSON.stringify(encryptBackup(json, opts.passphrase, (n) => Crypto.getRandomBytes(n)));
}

export class PickerCancelled extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'PickerCancelled';
  }
}

async function pickFolder(): Promise<Directory> {
  try {
    return await Directory.pickDirectoryAsync();
  } catch (e) {
    if (e instanceof Error && /cancel/i.test(e.message)) throw new PickerCancelled();
    throw e;
  }
}

/** Ask for a folder (system picker), then write each file into it. */
export async function saveFilesToFolder(files: readonly { name: string; text: string; mime: string }[]): Promise<string[]> {
  const dir = await pickFolder();
  return files.map((f) => {
    const out = dir.createFile(f.name, f.mime);
    out.write(f.text);
    return out.name;
  });
}

export const csvFiles = (db: Db) => exportCsv(db).map((f) => ({ name: f.name, text: f.csv, mime: 'text/csv', rows: f.rows }));

// ───────────────────────────── restore ─────────────────────────────

/** Open the system file picker for a backup and read it. */
export async function pickBackupText(): Promise<string> {
  const res = await File.pickFileAsync({ mimeTypes: ['application/json', 'application/octet-stream', 'text/plain'] });
  if (res.canceled) throw new PickerCancelled();
  return res.result.text();
}

export type OpenedBackup = { kind: 'encrypted'; envelope: EncryptedBackup } | { kind: 'plain'; result: ParseResult };

export function openBackupText(text: string, schemaVersion: number): OpenedBackup {
  try {
    const data: unknown = JSON.parse(text);
    if (isEncryptedBackup(data)) return { kind: 'encrypted', envelope: data };
    return { kind: 'plain', result: parseBackup(data, schemaVersion) };
  } catch {
    return { kind: 'plain', result: parseBackup(text, schemaVersion) };
  }
}

export function unlockBackup(envelope: EncryptedBackup, passphrase: string, schemaVersion: number): ParseResult {
  return parseBackup(decryptBackup(envelope, passphrase), schemaVersion);
}

/** Write bundled photos to app storage and point rows at them; unknown refs become null. */
function unpackPhotos(backup: Backup): void {
  const photos = backup.photos ?? {};
  const dir = photoDir();
  const written = new Map<string, string>();
  for (const [table, cols] of Object.entries(PHOTO_COLUMNS) as [keyof typeof PHOTO_COLUMNS, readonly string[]][]) {
    for (const row of backup.tables[table] ?? []) {
      for (const col of cols) {
        const ref = row[col];
        if (typeof ref !== 'string' || !ref) continue;
        const name = ref.startsWith(PHOTO_REF) ? ref.slice(PHOTO_REF.length).replace(/[^a-zA-Z0-9.-]/g, '') : '';
        const data = name ? photos[name] : undefined;
        if (!data) {
          row[col] = null;
          continue;
        }
        let uri = written.get(name);
        if (!uri) {
          if (!dir.exists) dir.create({ intermediates: true });
          const f = new File(dir, name);
          if (!f.exists) f.write(fromBase64(data));
          uri = f.uri;
          written.set(name, uri);
        }
        row[col] = uri;
      }
    }
  }
}

export function applyRestore(db: Db, backup: Backup, mode: RestoreMode): RestoreResult {
  unpackPhotos(backup);
  return restoreBackup(db, backup, mode);
}

// ───────────────────────────── clear ─────────────────────────────

/**
 * Erase everything the user created in this account: records, photos and
 * scheduled reminders. The AI gateway token is shared by every account on the
 * phone, so it's only removed when this is the only account. The bundled food
 * and exercise databases stay. The app returns to onboarding.
 */
export async function clearAllData(db: Db, repos: Pick<Repositories, 'reminders'>): Promise<void> {
  wipeUserData(db);
  const dir = photoDir();
  if (dir.exists) dir.delete();
  if (loadProfilesState().profiles.length <= 1) await setGatewayToken(null);
  await syncReminders(repos.reminders.getAll()).catch(() => {});
}
