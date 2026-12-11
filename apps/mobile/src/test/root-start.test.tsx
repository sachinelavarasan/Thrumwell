import { describe, expect, it, jest } from '@jest/globals';

import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import { createProfileEntry, loadProfilesState, saveProfilesState, setSetUpEntry } from '@/database/profiles';
import { resetFileSystem } from '@/test/mocks/expo-file-system';

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto') as typeof import('node:crypto');
  return { randomUUID: () => nodeCrypto.randomUUID(), getRandomBytes: (n: number) => new Uint8Array(nodeCrypto.randomBytes(n)) };
});
jest.mock('@/theme/fonts', () => ({ useAppFonts: () => [true, null] }));
jest.mock('@/services/network/connectivity', () => ({ startConnectivityMonitor: () => {}, useConnectivity: () => 'online' }));
jest.mock('@/database/client', () => ({
  openDatabase: () => (jest.requireActual('@/test/render') as typeof import('@/test/render')).createTestDatabase(),
}));

const page = (label: string) =>
  function Page() {
    return <Text>{label}</Text>;
  };
const routes = { _layout: RootLayout, '(tabs)/index': page('Home'), onboarding: page('Get started') };

describe('app start', () => {
  it('with no accounts set up, goes straight to creating the first one', async () => {
    resetFileSystem();
    renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Get started', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText('Who’s using Thrumwell?')).toBeNull();
  });

  it('with an account set up, lists accounts and can create a new one', async () => {
    resetFileSystem();
    saveProfilesState(setSetUpEntry(loadProfilesState(), 'default', true));
    renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByText('Who’s using Thrumwell?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Profile 1, Last used' })).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Create new account' }));
    fireEvent.changeText(screen.getByLabelText('Account name'), 'Ravi');
    fireEvent.press(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Get started', {}, { timeout: 3000 })).toBeTruthy();
    const state = loadProfilesState();
    expect(state.profiles.map((p) => p.name)).toEqual(['Profile 1', 'Ravi']);
    expect(state.profiles.find((p) => p.id === state.activeId)?.name).toBe('Ravi');
  });

  it('picking an account opens it', async () => {
    resetFileSystem();
    const first = setSetUpEntry(loadProfilesState(), 'default', true);
    const { state } = createProfileEntry(first, 'Ravi', 'ravi');
    saveProfilesState(state); // Ravi was last used and isn't set up
    renderRouter(routes, { initialUrl: '/' });

    expect(await screen.findByRole('button', { name: 'Open Ravi, Not set up yet · Last used' })).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Open Ravi, Not set up yet · Last used' }));
    expect(await screen.findByText('Get started', {}, { timeout: 3000 })).toBeTruthy();
  });
});
