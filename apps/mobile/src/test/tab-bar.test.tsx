import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Keyboard, Text } from 'react-native';

import TabsLayout from '@/app/(tabs)/_layout';
import { ScreenContainer } from '@/components/layout/screen';

import { createWrapper } from './render';

function tab(label: string) {
  function TabScreen() {
    return (
      <ScreenContainer>
        <Text>{label} screen</Text>
      </ScreenContainer>
    );
  }
  return TabScreen;
}

describe('bottom tab bar', () => {
  it('shows every tab, marks the selected one and navigates', async () => {
    const { Wrapper } = createWrapper();
    const router = renderRouter(
      {
        '(tabs)/_layout': TabsLayout,
        '(tabs)/index': tab('Today'),
        '(tabs)/food': tab('Food'),
        '(tabs)/activity': tab('Activity'),
        '(tabs)/progress': tab('Progress'),
        '(tabs)/profile': tab('Profile'),
      },
      { initialUrl: '/', wrapper: Wrapper },
    );

    expect(await screen.findByText('Today screen')).toBeTruthy();
    for (const name of ['Today', 'Food', 'Activity', 'Progress', 'Profile']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy();
    }
    expect(screen.getByRole('tab', { name: 'Today' }).props.accessibilityState).toMatchObject({ selected: true });

    fireEvent.press(screen.getByRole('tab', { name: 'Progress' }));
    expect(await screen.findByText('Progress screen')).toBeTruthy();
    expect(router.getPathname()).toBe('/progress');
    expect(screen.getByRole('tab', { name: 'Progress' }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('tab', { name: 'Today' }).props.accessibilityState).toMatchObject({ selected: false });
  });

  it('hides while the keyboard is open', async () => {
    const listeners: Record<string, () => void> = {};
    const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, cb) => {
      listeners[event] = cb as () => void;
      return { remove: () => {} } as ReturnType<typeof Keyboard.addListener>;
    });
    const { Wrapper } = createWrapper();
    renderRouter(
      { '(tabs)/_layout': TabsLayout, '(tabs)/index': tab('Today'), '(tabs)/food': tab('Food') },
      { initialUrl: '/', wrapper: Wrapper },
    );
    expect(await screen.findByRole('tab', { name: 'Today' })).toBeTruthy();
    act(() => listeners.keyboardWillShow?.());
    expect(screen.queryByRole('tab', { name: 'Today' })).toBeNull();
    act(() => listeners.keyboardWillHide?.());
    expect(screen.getByRole('tab', { name: 'Today' })).toBeTruthy();
    spy.mockRestore();
  });
});
