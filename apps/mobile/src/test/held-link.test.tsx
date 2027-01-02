import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import { loadProfilesState, saveProfilesState, setSetUpEntry } from '@/database/profiles';
import { dropOldLink, holdLink, takeHeldLink } from '@/services/held-link';
import { resetFileSystem } from '@/test/mocks/expo-file-system';
import { createTestDatabase } from '@/test/render';

jest.mock('@/theme/fonts', () => ({ useAppFonts: () => [true, null] }));
jest.mock('@/services/network/connectivity', () => ({ startConnectivityMonitor: () => {}, useConnectivity: () => 'online' }));
let mockDb: ReturnType<typeof createTestDatabase>;
jest.mock('@/database/client', () => ({ openDatabase: () => mockDb }));

const page = (label: string) =>
  function Page() {
    return <Text>{label}</Text>;
  };
const routes = {
  _layout: RootLayout,
  '(tabs)/index': page('Home'),
  'food/add': page('Add food'),
  onboarding: page('Get started'),
};

beforeEach(() => {
  takeHeldLink();
  resetFileSystem();
  saveProfilesState(setSetUpEntry(loadProfilesState(), 'default', true));
  mockDb = createTestDatabase();
  const body = { sex: 'male' as const, birthYear: 1995, heightCm: 180, activityLevel: 'moderate' as const };
  mockDb.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', ...body },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...suggestPlan({ ...body, weightKg: 80, goalType: 'cut' }), targetsSource: 'suggested' },
    weightKg: 80,
  });
});

describe('widget link behind the profile list', () => {
  it('opens Add food once a profile is picked', async () => {
    renderRouter(routes, { initialUrl: '/' });
    const open = await screen.findByRole('button', { name: /^Open / });
    act(() => holdLink('thrumwell://food/add'));
    fireEvent.press(open);
    expect(await screen.findByText('Add food', {}, { timeout: 3000 })).toBeTruthy();
    expect(takeHeldLink()).toBeNull();
    act(() => router.back());
    expect(await screen.findByText('Home')).toBeTruthy();
  });

  it('opens it once when the router kept the link too', async () => {
    renderRouter(routes, { initialUrl: '/food/add' });
    const open = await screen.findByRole('button', { name: /^Open / });
    act(() => holdLink('thrumwell://food/add'));
    fireEvent.press(open);
    expect(await screen.findByText('Add food', {}, { timeout: 3000 })).toBeTruthy();
    await waitFor(() => expect(router.canGoBack()).toBe(true));
    act(() => router.back());
    expect(await screen.findByText('Home')).toBeTruthy();
  });

  it('without a link, opens Today', async () => {
    renderRouter(routes, { initialUrl: '/' });
    fireEvent.press(await screen.findByRole('button', { name: /^Open / }));
    expect(await screen.findByText('Home', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText('Add food')).toBeNull();
  });
});

describe('held link', () => {
  it('ignores other links', () => {
    holdLink('thrumwell://');
    expect(takeHeldLink()).toBeNull();
  });

  it('forgets one the router already opened, but keeps one that came with the PIN screen', () => {
    const now = jest.spyOn(Date, 'now');
    now.mockReturnValue(1000);
    holdLink('thrumwell://food/add');
    now.mockReturnValue(1500);
    dropOldLink();
    expect(takeHeldLink()).toBe('/food/add');
    holdLink('thrumwell://food/add');
    now.mockReturnValue(60_000);
    dropOldLink();
    expect(takeHeldLink()).toBeNull();
    now.mockRestore();
  });
});
