import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';

import { LockScreen } from '@/components/layout/lock-screen';
import { getPhotoDir } from '@/lib/image';
import { ThemeProvider } from '@/theme/theme-provider';
import { fsMock, resetFileSystem } from '@/test/mocks/expo-file-system';

import { DATABASE_NAME } from './constants';
import {
  createProfileEntry,
  deleteProfileEntry,
  getActiveDatabaseName,
  loadProfilesState,
  isRecoveredName,
  RECOVERED_NAME_PREFIX,
  saveProfilesState,
  setActiveProfileEntry,
  setHealthOwnerEntry,
  type ProfilesState,
} from './profiles';
import { ProfilesProvider, useHealthOwnership, useProfiles, type ProfilesContextValue } from './profiles-context';

// expo-crypto has no native module under jest; jest.mock is hoisted above the imports.
let mockUuid = 0;
jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto') as typeof import('node:crypto');
  return {
    randomUUID: () => `id-${++mockUuid}`,
    getRandomBytes: (n: number) => new Uint8Array(nodeCrypto.randomBytes(n)),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_alg: string, data: string) => nodeCrypto.createHash('sha256').update(data).digest('hex'),
  };
});

const DB_DIR = 'file:///data/SQLite';
const REGISTRY = 'file:///doc/profiles.json';
const dbFile = (name: string) => `${DB_DIR}/${name}`;
const seedDb = (name: string) => {
  for (const s of ['', '-wal', '-shm']) fsMock.files.set(dbFile(name + s), new Uint8Array(8));
};
const seedPhotos = (profileId: string) => {
  const dir = getPhotoDir(profileId).uri;
  fsMock.dirs.add(dir);
  fsMock.files.set(`${dir}/p.jpg`, new Uint8Array(8));
  return dir;
};

beforeEach(() => resetFileSystem());

describe('account registry', () => {
  it('starts with one default account on the original database file', () => {
    const s = loadProfilesState();
    expect(s.profiles).toHaveLength(1);
    expect(s.activeId).toBe('default');
    expect(getActiveDatabaseName()).toBe(DATABASE_NAME);
  });

  it('gives each new account its own database and makes it active', () => {
    const { state, created } = createProfileEntry(loadProfilesState(), '  Priya ', 'abc');
    expect(created).toMatchObject({ id: 'abc', name: 'Priya', dbName: 'thrumwell-abc.db' });
    expect(state.activeId).toBe('abc');
    saveProfilesState(state);
    expect(loadProfilesState()).toEqual(state);
    expect(getActiveDatabaseName()).toBe('thrumwell-abc.db');
  });

  it('keeps photos in separate folders per account', () => {
    expect(getPhotoDir('default').uri).toBe('file:///doc/meal-photos');
    expect(getPhotoDir('abc').uri).toBe('file:///doc/meal-photos-abc');
  });

  it('falls back safely on a damaged registry or unknown active id', () => {
    fsMock.files.set(REGISTRY, new TextEncoder().encode('{not json'));
    expect(loadProfilesState().activeId).toBe('default');

    const two = createProfileEntry(loadProfilesState(), 'B', 'b').state;
    saveProfilesState({ ...two, activeId: 'gone' });
    expect(loadProfilesState().activeId).toBe('default');
  });

  it('never deletes the last account; deleting the active one activates another', () => {
    const one = loadProfilesState();
    expect(deleteProfileEntry(one, 'default').deleted).toBeNull();

    const two = createProfileEntry(one, 'B', 'b').state;
    const res = deleteProfileEntry(two, 'b');
    expect(res.deleted?.id).toBe('b');
    expect(res.state.activeId).toBe('default');
    expect(res.state.profiles.map((p) => p.id)).toEqual(['default']);
  });

  it('ignores switching to an unknown or already active account', () => {
    const s: ProfilesState = createProfileEntry(loadProfilesState(), 'B', 'b').state;
    expect(setActiveProfileEntry(s, 'nope')).toBe(s);
    expect(setActiveProfileEntry(s, 'b')).toBe(s);
    expect(setActiveProfileEntry(s, 'default').activeId).toBe('default');
  });
});

describe('<ProfilesProvider>', () => {
  /** Stands in for <DatabaseProvider>: records whether its files existed when it closed. */
  const closed: { db: string; filesPresent: boolean }[] = [];
  function FakeDatabase({ dbName }: { dbName: string }) {
    useEffect(
      () => () => {
        closed.push({ db: dbName, filesPresent: fsMock.files.has(dbFile(dbName)) });
      },
      [dbName],
    );
    return null;
  }

  function mount() {
    const ctx: { current: ProfilesContextValue | null } = { current: null };
    function Probe() {
      ctx.current = useProfiles();
      const { activeProfile } = ctx.current;
      return <FakeDatabase key={activeProfile.id} dbName={activeProfile.dbName} />;
    }
    render(
      <ProfilesProvider>
        <Probe />
      </ProfilesProvider>,
    );
    return () => ctx.current!;
  }

  beforeEach(() => {
    closed.length = 0;
  });

  it('adds, switches and persists accounts', () => {
    const ctx = mount();
    let created!: ReturnType<ProfilesContextValue['addProfile']>;
    act(() => {
      created = ctx().addProfile('Arun');
    });
    expect(ctx().activeProfile.id).toBe(created.id);
    expect(loadProfilesState().activeId).toBe(created.id);
    expect(ctx().profiles).toHaveLength(2);

    act(() => ctx().switchProfile('default'));
    expect(ctx().activeProfile.id).toBe('default');
    expect(loadProfilesState().activeId).toBe('default');
  });

  it('deletes the active account only after its database has closed', () => {
    const ctx = mount();
    let created!: ReturnType<ProfilesContextValue['addProfile']>;
    act(() => {
      created = ctx().addProfile('Arun');
    });
    seedDb(created.dbName);
    const photos = seedPhotos(created.id);

    act(() => ctx().removeProfile(created.id));

    expect(ctx().activeProfile.id).toBe('default');
    expect(closed).toContainEqual({ db: created.dbName, filesPresent: true });
    for (const s of ['', '-wal', '-shm']) expect(fsMock.files.has(dbFile(created.dbName + s))).toBe(false);
    expect(fsMock.dirs.has(photos)).toBe(false);
    expect(loadProfilesState().profiles.map((p) => p.id)).toEqual(['default']);
  });

  it('removes the original account’s photos too, leaving others untouched', () => {
    const ctx = mount();
    let created!: ReturnType<ProfilesContextValue['addProfile']>;
    act(() => {
      created = ctx().addProfile('Arun');
    });
    seedDb(DATABASE_NAME);
    const defaultPhotos = seedPhotos('default');
    const otherPhotos = seedPhotos(created.id);

    act(() => ctx().removeProfile('default'));

    expect(fsMock.files.has(dbFile(DATABASE_NAME))).toBe(false);
    expect(fsMock.dirs.has(defaultPhotos)).toBe(false);
    expect(fsMock.dirs.has(otherPhotos)).toBe(true);
    expect(ctx().activeProfile.id).toBe(created.id);
  });

  it('syncs the active account name from onboarding/profile edits', () => {
    const ctx = mount();
    act(() => ctx().syncActiveName('  Meena  '));
    expect(ctx().activeProfile.name).toBe('Meena');
    expect(loadProfilesState().profiles[0]!.name).toBe('Meena');
  });
});

describe('account list recovery', () => {
  it('rebuilds a damaged list from the account databases on disk', () => {
    seedDb(DATABASE_NAME);
    seedDb('thrumwell-abc.db');
    seedDb('thrumwell-def.db');
    fsMock.files.set(REGISTRY, new TextEncoder().encode('{"activeId": "abc", "profiles": [{"id": '));

    const s = loadProfilesState();
    expect(s.profiles.map((p) => p.id)).toEqual(['default', 'abc', 'def']);
    expect(s.profiles.map((p) => p.dbName)).toEqual([DATABASE_NAME, 'thrumwell-abc.db', 'thrumwell-def.db']);
    expect(s.profiles[1]!.name.startsWith(RECOVERED_NAME_PREFIX)).toBe(true);
    expect(isRecoveredName(s.profiles[1]!.name)).toBe(true);
    // The name older versions wrote.
    expect(isRecoveredName('Recovered account 1')).toBe(true);
    expect(isRecoveredName('Ravi')).toBe(false);
    expect(s.activeId).toBe('default');
    // Saved, so the next launch reads the same list.
    expect(loadProfilesState().profiles).toHaveLength(3);
  });

  it('rebuilds a missing list without inventing the deleted original account', () => {
    seedDb('thrumwell-abc.db');
    const s = loadProfilesState();
    expect(s.profiles.map((p) => p.id)).toEqual(['abc']);
    expect(s.activeId).toBe('abc');
  });

  it('leaves a fresh install alone', () => {
    expect(loadProfilesState().profiles.map((p) => p.id)).toEqual(['default']);
    expect(fsMock.files.has(REGISTRY)).toBe(false);
  });

  it('keeps PINs and the Health Connect owner across save and load', () => {
    const two = createProfileEntry(loadProfilesState(), 'B', 'b').state;
    const withOwner = setHealthOwnerEntry(two, 'b');
    const locked = { ...withOwner, profiles: withOwner.profiles.map((p) => (p.id === 'b' ? { ...p, pin: { salt: 's', hash: 'h' } } : p)) };
    saveProfilesState(locked);
    const back = loadProfilesState();
    expect(back.healthOwnerId).toBe('b');
    expect(back.profiles[1]!.pin).toEqual({ salt: 's', hash: 'h' });
  });
});

describe('Health Connect ownership', () => {
  it('has one owner at a time and is released when the owner is deleted', () => {
    const s = createProfileEntry(loadProfilesState(), 'B', 'b').state;
    expect(setHealthOwnerEntry(s, 'nope')).toBe(s);
    const owned = setHealthOwnerEntry(s, 'b');
    expect(owned.healthOwnerId).toBe('b');
    expect(setHealthOwnerEntry(owned, 'default').healthOwnerId).toBe('default');
    expect(deleteProfileEntry(owned, 'b').state.healthOwnerId).toBeNull();
    expect(deleteProfileEntry(owned, 'default').state.healthOwnerId).toBe('b');
  });

  it('lets only the owning account import', () => {
    const ctx: { current: ProfilesContextValue | null; own: ReturnType<typeof useHealthOwnership> | null } = {
      current: null,
      own: null,
    };
    function Probe() {
      ctx.current = useProfiles();
      ctx.own = useHealthOwnership();
      return null;
    }
    render(
      <ProfilesProvider>
        <Probe />
      </ProfilesProvider>,
    );
    // Nobody owns it yet: the active account may import.
    expect(ctx.own!.isOwner).toBe(true);
    act(() => ctx.own!.claim());
    act(() => {
      ctx.current!.addProfile('B');
    });
    expect(ctx.own!.isOwner).toBe(false);
    expect(ctx.own!.owner?.id).toBe('default');
    act(() => ctx.own!.claim());
    expect(ctx.own!.isOwner).toBe(true);
    act(() => ctx.own!.release());
    expect(ctx.current!.healthOwner).toBeNull();
  });
});

describe('PIN lock', () => {
  const typePin = (pin: string) => {
    for (const d of pin) fireEvent.press(screen.getByRole('button', { name: d }));
  };

  function mountLocked() {
    const ctx: { current: ProfilesContextValue | null } = { current: null };
    function Gate() {
      ctx.current = useProfiles();
      return ctx.current.locked ? <LockScreen /> : null;
    }
    render(
      <ThemeProvider>
        <ProfilesProvider>
          <Gate />
        </ProfilesProvider>
      </ThemeProvider>,
    );
    return () => ctx.current!;
  }

  it('locks an account on switching back to it, and unlocks with the right PIN only', async () => {
    const ctx = mountLocked();
    await act(async () => {
      await ctx().setPin('2468');
    });
    expect(ctx().locked).toBe(false);
    expect(ctx().activeProfile.pin).toBeDefined();

    act(() => {
      ctx().addProfile('B');
    });
    expect(ctx().locked).toBe(false); // B has no PIN
    act(() => ctx().switchProfile('default'));
    expect(ctx().locked).toBe(true);

    typePin('1111');
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText(/Wrong PIN/)).toBeTruthy();
    expect(ctx().locked).toBe(true);

    typePin('2468');
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(ctx().locked).toBe(false));
  });

  it('can switch to another account from the lock screen', async () => {
    const ctx = mountLocked();
    act(() => {
      ctx().addProfile('Arun');
    });
    await act(async () => {
      await ctx().setPin('2468');
    });
    act(() => ctx().switchProfile('default'));
    act(() => ctx().switchProfile(ctx().profiles[1]!.id));
    expect(ctx().locked).toBe(true);
    expect(screen.getByText('Arun')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Switch to Profile 1' }));
    expect(ctx().activeProfile.id).toBe('default');
    expect(ctx().locked).toBe(false);
  });

  it('pauses after too many wrong PINs', async () => {
    const ctx = mountLocked();
    act(() => {
      ctx().addProfile('Arun');
    });
    await act(async () => {
      await ctx().setPin('2468');
    });
    act(() => ctx().switchProfile('default'));
    act(() => ctx().switchProfile(ctx().profiles[1]!.id));
    for (let i = 0; i < 5; i++) {
      typePin('0000');
      fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
      await waitFor(() => expect(screen.getByLabelText('PIN').props.accessibilityValue.text).toBe('0 digits entered'));
    }
    expect(await screen.findByText(/Too many wrong tries/)).toBeTruthy();
  });

  it('deletes the last digit and needs four to unlock', async () => {
    const ctx = mountLocked();
    await act(async () => {
      await ctx().setPin('2468');
    });
    act(() => {
      ctx().addProfile('B');
    });
    act(() => ctx().switchProfile('default'));

    typePin('2469');
    fireEvent.press(screen.getByRole('button', { name: 'Delete last digit' }));
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
    typePin('8');
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(ctx().locked).toBe(false));
  });

  it('removes a PIN only with the current one', async () => {
    const ctx = mountLocked();
    await act(async () => {
      await ctx().setPin('2468');
    });
    let ok = true;
    await act(async () => {
      ok = await ctx().removePin('0000');
    });
    expect(ok).toBe(false);
    expect(ctx().activeProfile.pin).toBeDefined();
    await act(async () => {
      ok = await ctx().removePin('2468');
    });
    expect(ok).toBe(true);
    expect(ctx().activeProfile.pin).toBeUndefined();
    expect(loadProfilesState().profiles[0]!.pin).toBeUndefined();
  });
});
