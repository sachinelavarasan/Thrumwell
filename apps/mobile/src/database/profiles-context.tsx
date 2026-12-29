import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { closeDatabaseNow } from './closing';
import {
  createPinLock,
  createProfileEntry,
  deleteDatabaseFiles,
  deleteProfileEntry,
  deleteProfilePhotoDir,
  getActiveProfile,
  loadProfilesState,
  needsAccountPicker,
  renameProfileEntry,
  saveProfilesState,
  setActiveProfileEntry,
  setHealthOwnerEntry,
  setPinEntry,
  setSetUpEntry,
  verifyPin,
  type AppProfile,
  type ProfilesState,
} from './profiles';

/** A PIN-locked account locks again after this long in the background. */
export const RELOCK_AFTER_MS = 5 * 60_000;

export interface ProfilesContextValue {
  profiles: AppProfile[];
  activeProfile: AppProfile;
  switchProfile: (id: string) => void;
  addProfile: (name: string) => AppProfile;
  renameProfile: (id: string, name: string) => void;
  removeProfile: (id: string) => void;
  syncActiveName: (name: string) => void;
  /** The account that imports Health Connect data (null = unclaimed). */
  healthOwner: AppProfile | null;
  /** Make the active account the Health Connect importer. */
  claimHealth: () => void;
  /** Stop the active account importing (if it is the importer). */
  releaseHealth: () => void;
  /** The active account has a PIN and hasn't been unlocked this session. */
  locked: boolean;
  unlock: (pin: string) => Promise<boolean>;
  /** Set or replace the active account's PIN. */
  setPin: (pin: string) => Promise<void>;
  /** Remove the active account's PIN after checking the current one. */
  removePin: (currentPin: string) => Promise<boolean>;
  /** The app has just started and someone has to pick (or create) an account. */
  choosing: boolean;
  /** Open an account from the start-up list. */
  chooseAccount: (id: string) => void;
  /** Create an account from the start-up list and go to its setup. */
  createAccount: (name: string) => AppProfile;
  /** Record whether the active account has finished its first-run setup. */
  markSetUp: (setUp: boolean) => void;
}

const ProfilesContext = createContext<ProfilesContextValue | null>(null);

export function ProfilesProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ProfilesState>(loadProfilesState);
  // Source of truth for transitions, so side effects stay out of state updaters.
  const current = useRef(state);
  // Accounts whose files are removed once their database has been closed.
  const pendingDelete = useRef<AppProfile[]>([]);
  const [unlocked, setUnlocked] = useState<ReadonlySet<string>>(new Set());
  // Asked once per app start (this provider mounts when the app's screen starts).
  const [choosing, setChoosing] = useState(() => needsAccountPicker(state));

  const commit = useCallback((next: ProfilesState) => {
    if (next === current.current) return;
    current.current = next;
    saveProfilesState(next);
    setState(next);
  }, []);

  // Runs after the commit that removed the account: if it was the active one,
  // its <DatabaseProvider> has unmounted and scheduled the close; finish it before deleting the files.
  useEffect(() => {
    const queue = pendingDelete.current.splice(0);
    for (const p of queue) {
      closeDatabaseNow(p.dbName);
      deleteDatabaseFiles(p.dbName);
      deleteProfilePhotoDir(p.id);
    }
  }, [state]);

  // Re-lock after a while in the background.
  useEffect(() => {
    let leftAt = 0;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') leftAt = Date.now();
      else if (s === 'active' && leftAt && Date.now() - leftAt >= RELOCK_AFTER_MS) setUnlocked(new Set());
    });
    return () => sub.remove();
  }, []);

  const switchProfile = useCallback(
    (id: string) => {
      const prev = current.current.activeId;
      commit(setActiveProfileEntry(current.current, id));
      // Leaving an account locks it again.
      setUnlocked((s) => {
        if (prev === current.current.activeId || !s.has(prev)) return s;
        const next = new Set(s);
        next.delete(prev);
        return next;
      });
    },
    [commit],
  );

  const addProfile = useCallback(
    (name: string) => {
      const prev = current.current.activeId;
      const { state: next, created } = createProfileEntry(current.current, name);
      commit(next);
      setUnlocked((s) => {
        if (!s.has(prev)) return s;
        const n = new Set(s);
        n.delete(prev);
        return n;
      });
      return created;
    },
    [commit],
  );

  const renameProfile = useCallback(
    (id: string, name: string) => commit(renameProfileEntry(current.current, id, name)),
    [commit],
  );

  const removeProfile = useCallback(
    (id: string) => {
      const { state: next, deleted } = deleteProfileEntry(current.current, id);
      if (deleted) pendingDelete.current.push(deleted);
      commit(next);
    },
    [commit],
  );

  const syncActiveName = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      const active = getActiveProfile(current.current);
      if (!trimmed || active.name === trimmed) return;
      commit(renameProfileEntry(current.current, active.id, trimmed));
    },
    [commit],
  );

  const claimHealth = useCallback(() => commit(setHealthOwnerEntry(current.current, current.current.activeId)), [commit]);

  const releaseHealth = useCallback(() => {
    if (current.current.healthOwnerId === current.current.activeId) commit(setHealthOwnerEntry(current.current, null));
  }, [commit]);

  const unlock = useCallback(async (pin: string) => {
    const active = getActiveProfile(current.current);
    if (!active.pin) return true;
    if (!(await verifyPin(active.pin, pin))) return false;
    setUnlocked((s) => new Set(s).add(active.id));
    return true;
  }, []);

  const setPin = useCallback(
    async (pin: string) => {
      const lock = await createPinLock(pin);
      const id = current.current.activeId;
      commit(setPinEntry(current.current, id, lock));
      setUnlocked((s) => new Set(s).add(id));
    },
    [commit],
  );

  const removePin = useCallback(
    async (currentPin: string) => {
      const active = getActiveProfile(current.current);
      if (!active.pin) return true;
      if (!(await verifyPin(active.pin, currentPin))) return false;
      commit(setPinEntry(current.current, active.id, null));
      return true;
    },
    [commit],
  );

  const chooseAccount = useCallback(
    (id: string) => {
      switchProfile(id);
      setChoosing(false);
    },
    [switchProfile],
  );

  const createAccount = useCallback(
    (name: string) => {
      const created = addProfile(name);
      setChoosing(false);
      return created;
    },
    [addProfile],
  );

  const markSetUp = useCallback(
    (setUp: boolean) => commit(setSetUpEntry(current.current, current.current.activeId, setUp)),
    [commit],
  );

  const activeProfile = useMemo(() => getActiveProfile(state), [state]);
  const healthOwner = useMemo(
    () => state.profiles.find((p) => p.id === state.healthOwnerId) ?? null,
    [state.profiles, state.healthOwnerId],
  );
  const locked = !!activeProfile.pin && !unlocked.has(activeProfile.id);

  const value = useMemo<ProfilesContextValue>(
    () => ({
      profiles: state.profiles,
      activeProfile,
      switchProfile,
      addProfile,
      renameProfile,
      removeProfile,
      syncActiveName,
      healthOwner,
      claimHealth,
      releaseHealth,
      locked,
      unlock,
      setPin,
      removePin,
      choosing,
      chooseAccount,
      createAccount,
      markSetUp,
    }),
    [
      state.profiles,
      activeProfile,
      switchProfile,
      addProfile,
      renameProfile,
      removeProfile,
      syncActiveName,
      healthOwner,
      claimHealth,
      releaseHealth,
      locked,
      unlock,
      setPin,
      removePin,
      choosing,
      chooseAccount,
      createAccount,
      markSetUp,
    ],
  );

  return <ProfilesContext value={value}>{children}</ProfilesContext>;
}

export function useProfiles(): ProfilesContextValue {
  const ctx = use(ProfilesContext);
  if (!ctx) throw new Error('useProfiles must be used within <ProfilesProvider>');
  return ctx;
}

export function useOptionalProfiles(): ProfilesContextValue | null {
  return use(ProfilesContext);
}

/**
 * Health Connect ownership for the active account. Without a provider (tests)
 * or when nobody has claimed it yet, the active account may import.
 */
export function useHealthOwnership(): {
  isOwner: boolean;
  owner: AppProfile | null;
  claim: () => void;
  release: () => void;
} {
  const ctx = use(ProfilesContext);
  if (!ctx) return { isOwner: true, owner: null, claim: noop, release: noop };
  const owner = ctx.healthOwner;
  return {
    isOwner: owner === null || owner.id === ctx.activeProfile.id,
    owner,
    claim: ctx.claimHealth,
    release: ctx.releaseHealth,
  };
}

const noop = () => {};
