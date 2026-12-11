import { describe, expect, it, jest } from '@jest/globals';

import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import RootLayout from '@/app/_layout';
import ProfilesScreen from '@/app/settings/profiles';
import { resetFileSystem } from '@/test/mocks/expo-file-system';

jest.mock('@/theme/fonts', () => ({ useAppFonts: () => [true, null] }));
jest.mock('@/services/network/connectivity', () => ({ startConnectivityMonitor: () => {}, useConnectivity: () => 'online' }));
jest.mock('@/database/client', () => ({
  openDatabase: () => (jest.requireActual('@/test/render') as typeof import('@/test/render')).createTestDatabase(),
}));

const page = (label: string) =>
  function Page() {
    return <Text>{label}</Text>;
  };

describe('Accounts opened with no history before onboarding', () => {
  it('back goes to onboarding', async () => {
    resetFileSystem();
    renderRouter(
      {
        _layout: RootLayout,
        '(tabs)/index': page('Home'),
        onboarding: page('Welcome to onboarding'),
        'settings/profiles': ProfilesScreen,
      },
      { initialUrl: '/settings/profiles' },
    );
    expect(await screen.findByText('Accounts')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Welcome to onboarding', {}, { timeout: 3000 })).toBeTruthy();
  });
});

describe('Accounts before the account is set up', () => {
  it('doesn’t offer a PIN yet', async () => {
    resetFileSystem();
    renderRouter(
      { _layout: RootLayout, onboarding: page('Welcome to onboarding'), 'settings/profiles': ProfilesScreen },
      { initialUrl: '/settings/profiles' },
    );
    expect(await screen.findByText('Accounts')).toBeTruthy();
    expect(screen.queryByText(/with a PIN/)).toBeNull();
  });
});

describe('first launch', () => {
  it('opens the setup, not Accounts, before the account is set up', async () => {
    resetFileSystem();
    renderRouter(
      {
        _layout: RootLayout,
        '(tabs)/index': page('Home'),
        onboarding: page('Welcome to onboarding'),
        'settings/profiles': ProfilesScreen,
      },
      { initialUrl: '/' },
    );
    expect(await screen.findByText('Welcome to onboarding', {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText('Accounts')).toBeNull();
  });
});
