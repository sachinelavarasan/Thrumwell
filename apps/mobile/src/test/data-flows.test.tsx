import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import RestoreScreen from '@/app/restore';
import DataSettingsScreen from '@/app/settings/data';
import { decryptBackup, encryptBackup, fromBase64, toBase64, WrongPassphraseError } from '@/services/backup/envelope';

import { fsMock, resetFileSystem } from './mocks/expo-file-system';
import { mockNet } from './network-mocks';
import { createTestDatabase, createWrapper } from './render';

jest.mock('@/services/ai/token', () => require('@/test/network-mocks').tokenMock);
jest.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(require('crypto').randomBytes(n)),
  randomUUID: () => require('crypto').randomUUID(),
}));

const routes = { 'settings/data': DataSettingsScreen, restore: RestoreScreen };
const PHOTO = 'file:///doc/meal-photos/p1.jpg';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]);

function onboarded(name = 'Asha') {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const body = { sex: 'female' as const, birthYear, heightCm: 165, activityLevel: 'moderate' as const };
  const plan = suggestPlan({ ...body, weightKg: 64, goalType: 'maintain' });
  handle.repositories.profile.completeOnboarding({
    profile: { name, ...body },
    goal: { goalType: 'maintain', startWeightKg: 64, targetWeightKg: 64, ...plan, targetsSource: 'suggested' },
    weightKg: 64,
  });
  return handle;
}

const item = (name: string, calories: number) => ({
  foodItemId: null,
  name,
  quantity: 1,
  unit: 'serving',
  grams: 150,
  calories,
  proteinG: 8,
  carbsG: 30,
  fatG: 6,
  fiberG: 3,
  verification: 'user' as const,
});

/** Asha's phone: two meals (one with a photo), a stray photo file and a weigh-in. */
function ashaPhone() {
  const handle = onboarded();
  const { diary } = handle.repositories;
  diary.addEntry({
    localDate: '2026-12-01',
    eatenAt: new Date(2026, 11, 1, 13).getTime(),
    mealType: 'lunch',
    source: 'ai',
    items: [item('Idli', 240)],
    photoPath: PHOTO,
  });
  diary.addEntry({
    localDate: '2026-12-02',
    eatenAt: new Date(2026, 11, 2, 20).getTime(),
    mealType: 'dinner',
    source: 'manual',
    items: [item('Rajma chawal', 520)],
  });
  fsMock.dirs.add('file:///doc/meal-photos');
  fsMock.files.set(PHOTO, JPEG);
  fsMock.files.set('file:///doc/meal-photos/orphan.jpg', new Uint8Array(2048));
  return handle;
}

const savedBackup = () => [...fsMock.files.keys()].find((k) => k.startsWith('file:///picked/thrumwell-backup-'));

beforeEach(() => {
  resetFileSystem();
  mockNet.token = null;
});

describe('backup encryption', () => {
  it('round-trips and rejects a wrong passphrase', () => {
    const random = (n: number) => new Uint8Array(require('crypto').randomBytes(n));
    const env = encryptBackup('{"hello":"wörld"}', 'correct horse', random, 1000);
    expect(env).toMatchObject({ format: 'thrumwell-backup-encrypted', cipher: 'aes-256-gcm', kdf: { iterations: 1000 } });
    expect(env.data).not.toContain('hello');
    expect(decryptBackup(env, 'correct horse')).toBe('{"hello":"wörld"}');
    expect(() => decryptBackup(env, 'wrong horse')).toThrow(WrongPassphraseError);
  });

  it('encodes base64 like the platform does', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 31, 256]) {
      const bytes = new Uint8Array(require('crypto').randomBytes(len));
      const b64 = toBase64(bytes);
      expect(b64).toBe(Buffer.from(bytes).toString('base64'));
      expect([...fromBase64(b64)]).toEqual([...bytes]);
    }
  });
});

describe('Data & storage', () => {
  it('shows storage use and cleans up unused photos', async () => {
    const handle = ashaPhone();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/data', wrapper: Wrapper });

    expect(await screen.findByLabelText(/^Meal photos: 2 · /)).toBeTruthy();
    expect(screen.getByText(/1 unused photo \(2 KB\)/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Clean up' }));
    expect(await screen.findByText(/Removed 1 file \(2 KB\), fixed 0 links/)).toBeTruthy();
    expect(fsMock.files.has(PHOTO)).toBe(true);
    expect(fsMock.files.has('file:///doc/meal-photos/orphan.jpg')).toBe(false);
  });

  it('forgets links to photos that are gone', async () => {
    const handle = ashaPhone();
    fsMock.files.delete(PHOTO);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/data', wrapper: Wrapper });
    expect(await screen.findByText(/1 meal pointing to a missing photo/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Clean up' }));
    expect(await screen.findByText(/fixed 1 link\./)).toBeTruthy();
    expect(handle.repositories.diary.day('2026-12-01').meals.flatMap((m) => m.logs)[0]?.photoPath).toBeNull();
  });

  it('saves a plain backup to the chosen folder, and a cancelled picker is not an error', async () => {
    const handle = ashaPhone();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/data', wrapper: Wrapper });

    fsMock.pickedFolder = null;
    fireEvent.press(await screen.findByRole('button', { name: 'Save backup' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save backup' }).props.accessibilityState).toMatchObject({ disabled: false }),
    );
    expect(screen.queryByText('Couldn’t save the backup')).toBeNull();
    expect(handle.repositories.settings.get('lastBackupAt')).toBe(0);

    fsMock.pickedFolder = 'file:///picked';
    fireEvent.press(screen.getByRole('button', { name: 'Save backup' }));
    expect(await screen.findByText(/^Saved thrumwell-backup-profile-1-\d{4}-\d\d-\d\d-\d{4}\.json$/)).toBeTruthy();
    const json = JSON.parse(new TextDecoder().decode(fsMock.files.get(savedBackup()!)));
    expect(json.format).toBe('thrumwell-backup');
    expect(handle.repositories.settings.get('lastBackupAt')).toBeGreaterThan(0);
    expect(json.tables.food_logs).toHaveLength(2);
    // Without photos, device paths are not carried over.
    expect(json.tables.food_logs.map((l: { photoPath: string | null }) => l.photoPath)).toEqual([null, null]);
    expect(json.photos).toBeUndefined();
  });

  it('exports CSV files', async () => {
    const { Wrapper } = createWrapper(ashaPhone());
    renderRouter(routes, { initialUrl: '/settings/data', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Export CSV' }));
    expect(await screen.findByText(/food-diary.csv \(2 rows\), workouts.csv \(0 rows\), weight.csv \(1 rows\)/)).toBeTruthy();
    expect(new TextDecoder().decode(fsMock.files.get('file:///picked/food-diary.csv'))).toContain(
      'Rajma chawal,1,serving,150,520',
    );
  });

  it('erases everything after confirmation', async () => {
    const handle = ashaPhone();
    mockNet.token = 'secret';
    handle.repositories.reminders.set('meals', { enabled: true });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/settings/data', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Erase all data' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Erase everything' }));
    await waitFor(() => expect(handle.repositories.profile.isOnboarded()).toBe(false));
    expect(handle.repositories.diary.day('2026-12-02').itemCount).toBe(0);
    expect(handle.repositories.reminders.getAll().meals.enabled).toBe(false);
    expect(fsMock.files.has(PHOTO)).toBe(false);
    await waitFor(() => expect(mockNet.token).toBeNull());
    // Built-in foods survive.
    expect(handle.repositories.foods.search('idli').length).toBeGreaterThan(0);
  });
});

describe('restore', () => {
  async function encryptedBackupOfAsha(): Promise<string> {
    const { Wrapper } = createWrapper(ashaPhone());
    const r = renderRouter(routes, { initialUrl: '/settings/data', wrapper: Wrapper });
    fireEvent(await screen.findByLabelText('Include meal photos'), 'valueChange', true);
    fireEvent(screen.getByLabelText('Encrypt with a passphrase'), 'valueChange', true);
    fireEvent.changeText(screen.getByLabelText('Passphrase'), 'masala dosa 42');
    fireEvent.changeText(screen.getByLabelText('Repeat passphrase'), 'masala dosa 42');
    fireEvent.press(screen.getByRole('button', { name: 'Save backup' }));
    expect(await screen.findByText(/^Saved thrumwell-backup-.*\.encrypted\.json$/, {}, { timeout: 5000 })).toBeTruthy();
    r.unmount();
    const path = savedBackup()!;
    const text = new TextDecoder().decode(fsMock.files.get(path));
    expect(text).not.toContain('Idli');
    // A new phone: no files except the backup.
    fsMock.files.clear();
    fsMock.dirs = new Set(['file:///doc']);
    fsMock.files.set('file:///downloads/backup.json', new TextEncoder().encode(text));
    fsMock.pickedFile = 'file:///downloads/backup.json';
    return text;
  }

  it('restores an encrypted backup with photos onto a new phone', async () => {
    await encryptedBackupOfAsha();
    const handle = createTestDatabase();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/restore', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Choose backup file' }));
    fireEvent.changeText(await screen.findByLabelText('Passphrase'), 'wrong passphrase');
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('That passphrase doesn’t open this backup.', {}, { timeout: 5000 })).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Passphrase'), 'masala dosa 42');
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('Asha’s backup', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByLabelText('Meals logged: 2, 2 new')).toBeTruthy();
    expect(screen.getByText('Includes 1 meal photos.')).toBeTruthy();
    expect(handle.repositories.profile.isOnboarded()).toBe(false); // nothing changed yet

    fireEvent.press(screen.getByRole('button', { name: 'Add to this phone' }));
    expect(await screen.findByText('Restore complete')).toBeTruthy();
    expect(handle.repositories.profile.get()?.name).toBe('Asha');
    const lunch = handle.repositories.diary.day('2026-12-01').meals.flatMap((m) => m.logs)[0]!;
    expect(lunch.photoPath).toBe(PHOTO);
    expect([...fsMock.files.get(PHOTO)!]).toEqual([...JPEG]);
  });

  it('adds to an existing phone without overwriting, or replaces after confirmation', async () => {
    await encryptedBackupOfAsha();
    const handle = onboarded('Ravi');
    handle.repositories.diary.addEntry({
      localDate: '2026-12-05',
      eatenAt: new Date(2026, 11, 5, 9).getTime(),
      mealType: 'breakfast',
      source: 'manual',
      items: [item('Poha', 300)],
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/restore', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Choose backup file' }));
    fireEvent.changeText(await screen.findByLabelText('Passphrase'), 'masala dosa 42');
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText(/including your current profile, goal and preferences/, {}, { timeout: 5000 })).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Replace all data instead' }));
    expect(await screen.findByText('Replace all data on this phone?')).toBeTruthy();
    // The dialog's Cancel renders after the screen's own Cancel button.
    fireEvent.press(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    expect(handle.repositories.profile.get()?.name).toBe('Ravi');

    fireEvent.press(screen.getByRole('button', { name: 'Add to this phone' }));
    expect(await screen.findByText('Restore complete')).toBeTruthy();
    expect(handle.repositories.profile.get()?.name).toBe('Ravi');
    expect(handle.repositories.diary.day('2026-12-05').totals.calories).toBe(300);
    expect(handle.repositories.diary.day('2026-12-02').totals.calories).toBe(520);
  });

  it('refuses files that aren’t backups', async () => {
    fsMock.files.set('file:///downloads/notes.json', new TextEncoder().encode('{"hello":1}'));
    fsMock.pickedFile = 'file:///downloads/notes.json';
    const handle = onboarded();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/restore', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Choose backup file' }));
    expect(await screen.findByText('This file isn’t a Thrumwell backup.')).toBeTruthy();
  });
});
