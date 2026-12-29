import { describe, expect, it, jest } from '@jest/globals';

import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import { createPinLock, loadProfilesState, saveProfilesState, setPinEntry } from '@/database/profiles';
import { resetFileSystem } from '@/test/mocks/expo-file-system';

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto') as typeof import('node:crypto');
  return {
    randomUUID: () => nodeCrypto.randomUUID(),
    getRandomBytes: (n: number) => new Uint8Array(nodeCrypto.randomBytes(n)),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (_alg: string, data: string) => nodeCrypto.createHash('sha256').update(data).digest('hex'),
  };
});
// Like the device: fonts finish loading after the first render.
jest.mock('@/theme/fonts', () => {
  const { useEffect, useState } = require('react') as typeof import('react');
  return {
    useAppFonts: () => {
      const [loaded, setLoaded] = useState(false);
      useEffect(() => {
        const t = setTimeout(() => setLoaded(true), 10);
        return () => clearTimeout(t);
      }, []);
      return [loaded, null];
    },
  };
});
jest.mock('@/services/network/connectivity', () => ({ startConnectivityMonitor: () => {}, useConnectivity: () => 'online' }));
jest.mock('@/database/client', () => ({
  openDatabase: () => (jest.requireActual('@/test/render') as typeof import('@/test/render')).createTestDatabase(),
}));

const page = (label: string) =>
  function Page() {
    return <Text>{label}</Text>;
  };

describe('root layout with a PIN-locked account', () => {
  it('opens the app after the right PIN', async () => {
    resetFileSystem();
    const state = loadProfilesState();
    saveProfilesState(setPinEntry(state, state.activeId, await createPinLock('1234')));

    renderRouter({ _layout: RootLayout, index: page('Home'), onboarding: page('Welcome to onboarding') }, { initialUrl: '/' });

    expect(await screen.findByText('This account is locked')).toBeTruthy();
    for (const d of '1234') fireEvent.press(screen.getByRole('button', { name: d }));
    fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByText('Home', {}, { timeout: 5000 })).toBeTruthy();
    expect(screen.queryByText('This account is locked')).toBeNull();
  });
});
