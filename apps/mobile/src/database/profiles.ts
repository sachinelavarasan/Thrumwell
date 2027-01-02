import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { defaultDatabaseDirectory } from 'expo-sqlite';

import { DATABASE_NAME } from './constants';

/** Salted SHA-256 of an account PIN. A privacy lock, not encryption: the database file itself is not encrypted. */
export interface PinLock {
  salt: string;
  hash: string;
}

export interface AppProfile {
  id: string;
  name: string;
  dbName: string;
  createdAt: string;
  pin?: PinLock;
  /** Finished the first-run setup (profile + goal). Unset for a new account. */
  setUp?: boolean;
}

export interface ProfilesState {
  activeId: string;
  profiles: AppProfile[];
  /**
   * The one account that imports from Health Connect. Its data is shared by
   * the whole phone, so two accounts importing it would get the same steps.
   * null = nobody has claimed it yet.
   */
  healthOwnerId: string | null;
}

const REGISTRY_FILE = 'profiles.json';
export const DEFAULT_PROFILE_ID = 'default';
const PHOTO_DIR = 'meal-photos';
export const RECOVERED_NAME_PREFIX = 'Recovered profile';

/** Still a placeholder name? Older versions wrote "Recovered account 1". */
export const isRecoveredName = (name: string) => /^Recovered (profile|account)\b/.test(name);
const ACCOUNT_DB_RE = /^thrumwell-([A-Za-z0-9-]+)\.db$/;

/** Each account keeps its meal photos in its own folder under documents. */
export function photoDirName(profileId: string): string {
  return profileId === DEFAULT_PROFILE_ID ? PHOTO_DIR : `${PHOTO_DIR}-${profileId}`;
}

const dbNameFor = (id: string) => (id === DEFAULT_PROFILE_ID ? DATABASE_NAME : `thrumwell-${id}.db`);

function registryFile(): File {
  return new File(Paths.document, REGISTRY_FILE);
}

function databaseDir(): string {
  const dir = String(defaultDatabaseDirectory ?? '');
  if (!dir) return '';
  return dir.startsWith('file:') ? dir : `file://${dir}`;
}

function defaultProfile(): AppProfile {
  return { id: DEFAULT_PROFILE_ID, name: 'Profile 1', dbName: DATABASE_NAME, createdAt: new Date().toISOString() };
}

function defaultState(): ProfilesState {
  return { activeId: DEFAULT_PROFILE_ID, profiles: [defaultProfile()], healthOwnerId: null };
}

/** Account database files on disk, by account id (`default` for the original file). */
export function scanAccountDatabases(): string[] {
  const base = databaseDir();
  if (!base) return [];
  try {
    const ids: string[] = [];
    for (const entry of new Directory(base).list()) {
      if (!(entry instanceof File)) continue;
      if (entry.name === DATABASE_NAME) ids.push(DEFAULT_PROFILE_ID);
      else {
        const m = ACCOUNT_DB_RE.exec(entry.name);
        if (m) ids.push(m[1]!);
      }
    }
    return ids;
  } catch {
    return [];
  }
}

/**
 * The account list is missing or unreadable: rebuild it from the account
 * databases on disk so no one's data silently disappears. Names come back as
 * placeholders and are refreshed from each account's own profile on open.
 */
function recoverState(): ProfilesState {
  const ids = scanAccountDatabases();
  if (ids.length === 0) return defaultState();
  const now = new Date().toISOString();
  const ordered = [...ids.filter((id) => id === DEFAULT_PROFILE_ID), ...ids.filter((id) => id !== DEFAULT_PROFILE_ID)];
  const profiles = ordered.map((id, i) =>
    id === DEFAULT_PROFILE_ID && ordered.length === 1
      ? defaultProfile()
      : // Each had its own database, so it was in use: list it as set up.
        { id, name: `${RECOVERED_NAME_PREFIX} ${i + 1}`, dbName: dbNameFor(id), createdAt: now, setUp: true },
  );
  return { activeId: profiles[0]!.id, profiles, healthOwnerId: null };
}

const isPin = (v: unknown): v is PinLock =>
  typeof v === 'object' && v !== null && typeof (v as PinLock).salt === 'string' && typeof (v as PinLock).hash === 'string';

function parseRegistry(text: string): ProfilesState | null {
  const parsed = JSON.parse(text) as Partial<ProfilesState> | null;
  if (!parsed || !Array.isArray(parsed.profiles)) return null;
  const valid: AppProfile[] = [];
  for (const p of parsed.profiles as unknown[]) {
    const r = p as Partial<AppProfile> | null;
    if (typeof r?.id !== 'string' || typeof r.name !== 'string' || typeof r.dbName !== 'string') continue;
    valid.push({
      id: r.id,
      name: r.name,
      dbName: r.dbName,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      ...(isPin(r.pin) ? { pin: r.pin } : {}),
      ...(r.setUp === true ? { setUp: true } : {}),
    });
  }
  if (valid.length === 0) return null;
  const activeId = valid.some((p) => p.id === parsed.activeId) ? parsed.activeId! : valid[0]!.id;
  const healthOwnerId = valid.some((p) => p.id === parsed.healthOwnerId) ? parsed.healthOwnerId! : null;
  return { activeId, profiles: valid, healthOwnerId };
}

export function loadProfilesState(): ProfilesState {
  const f = registryFile();
  let exists = false;
  try {
    exists = f.exists;
    if (exists) {
      const state = parseRegistry(f.textSync());
      if (state) return state;
    }
  } catch {
    // Unreadable: recover below.
  }
  const recovered = recoverState();
  // Only persist when there was something to recover, so a fresh install stays untouched.
  if (exists || recovered.profiles.length > 1 || recovered.profiles[0]!.id !== DEFAULT_PROFILE_ID) {
    saveProfilesState(recovered);
  }
  return recovered;
}

export function saveProfilesState(state: ProfilesState): void {
  try {
    registryFile().write(JSON.stringify(state));
  } catch {
    // Non-fatal in test/restricted environments.
  }
}

export function getActiveProfile(state: ProfilesState = loadProfilesState()): AppProfile {
  return state.profiles.find((p) => p.id === state.activeId) ?? state.profiles[0]!;
}

export function getActiveDatabaseName(): string {
  return getActiveProfile().dbName;
}

/*
 * The *Entry functions are pure state transitions: the caller persists the
 * result with saveProfilesState and removes files only after the deleted
 * account's database is closed.
 */

export function createProfileEntry(
  state: ProfilesState,
  name: string,
  id: string = Crypto.randomUUID(),
): { state: ProfilesState; created: AppProfile } {
  const trimmed = name.trim() || `Profile ${state.profiles.length + 1}`;
  const created: AppProfile = { id, name: trimmed, dbName: dbNameFor(id), createdAt: new Date().toISOString() };
  return { state: { ...state, activeId: created.id, profiles: [...state.profiles, created] }, created };
}

export function renameProfileEntry(state: ProfilesState, id: string, name: string): ProfilesState {
  const trimmed = name.trim();
  if (!trimmed) return state;
  return { ...state, profiles: state.profiles.map((p) => (p.id === id ? { ...p, name: trimmed } : p)) };
}

export function setActiveProfileEntry(state: ProfilesState, id: string): ProfilesState {
  if (!state.profiles.some((p) => p.id === id) || state.activeId === id) return state;
  return { ...state, activeId: id };
}

export function setHealthOwnerEntry(state: ProfilesState, id: string | null): ProfilesState {
  if (state.healthOwnerId === id || (id !== null && !state.profiles.some((p) => p.id === id))) return state;
  return { ...state, healthOwnerId: id };
}

export function setSetUpEntry(state: ProfilesState, id: string, setUp: boolean): ProfilesState {
  const target = state.profiles.find((p) => p.id === id);
  if (!target || !!target.setUp === setUp) return state;
  return {
    ...state,
    profiles: state.profiles.map((p) => {
      if (p.id !== id) return p;
      if (setUp) return { ...p, setUp: true };
      const { setUp: _cleared, ...rest } = p;
      return rest;
    }),
  };
}

/**
 * Show "who's using Thrumwell?" at start once there is someone to choose:
 * an account that's been set up, or more than one account. A fresh install
 * goes straight to creating the first account.
 */
export function needsAccountPicker(state: ProfilesState): boolean {
  return state.profiles.length > 1 || state.profiles.some((p) => p.setUp);
}

export function setPinEntry(state: ProfilesState, id: string, pin: PinLock | null): ProfilesState {
  return {
    ...state,
    profiles: state.profiles.map((p) => {
      if (p.id !== id) return p;
      if (pin) return { ...p, pin };
      const { pin: _removed, ...rest } = p;
      return rest;
    }),
  };
}

export function deleteDatabaseFiles(dbName: string): void {
  try {
    const base = databaseDir();
    if (!base) return;
    for (const suffix of ['', '-wal', '-shm']) {
      const f = new File(base, `${dbName}${suffix}`);
      if (f.exists) f.delete();
    }
  } catch {
    // Best-effort file cleanup.
  }
}

export function deleteProfilePhotoDir(id: string): void {
  try {
    const photos = new Directory(Paths.document, photoDirName(id));
    if (photos.exists) photos.delete();
  } catch {
    // Best-effort file cleanup.
  }
}

export function deleteProfileEntry(state: ProfilesState, id: string): { state: ProfilesState; deleted: AppProfile | null } {
  if (state.profiles.length <= 1) return { state, deleted: null };
  const target = state.profiles.find((p) => p.id === id);
  if (!target) return { state, deleted: null };
  const remaining = state.profiles.filter((p) => p.id !== id);
  const next: ProfilesState = {
    activeId: state.activeId === id ? remaining[0]!.id : state.activeId,
    profiles: remaining,
    healthOwnerId: state.healthOwnerId === id ? null : state.healthOwnerId,
  };
  return { state: next, deleted: target };
}

// ───────────────────────────── PIN ─────────────────────────────

export const PIN_RE = /^\d{4,8}$/;

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

async function hashPin(salt: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export async function createPinLock(pin: string): Promise<PinLock> {
  if (!PIN_RE.test(pin)) throw new Error('PIN must be 4–8 digits');
  const salt = toHex(Crypto.getRandomBytes(16));
  return { salt, hash: await hashPin(salt, pin) };
}

export async function verifyPin(lock: PinLock, pin: string): Promise<boolean> {
  return (await hashPin(lock.salt, pin)) === lock.hash;
}
