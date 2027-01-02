import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { BackHandler, Text } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { goBackOr, leave } from '@/lib/navigation';
import { createWrapper } from '@/test/render';

const Plain = (label: string) =>
  function Page() {
    return <Text>{label}</Text>;
  };
const Add = () => (
  <ScreenContainer ripple>
    <StackHeader title="Add" />
  </ScreenContainer>
);
const open = async () => {
  renderRouter({ index: Plain('Home'), other: Plain('Other'), add: Add }, { initialUrl: '/other', wrapper: createWrapper().Wrapper });
  act(() => router.push('/add' as never));
  await screen.findByText('Add');
};

describe('a screen that opens as a circle', () => {
  it('goes back once with its button', async () => {
    await open();
    const back = jest.spyOn(router, 'back');
    const button = screen.getByRole('button', { name: 'Back' });
    fireEvent.press(button);
    expect(await screen.findByText('Other')).toBeTruthy();
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it('goes back with Android Back', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener');
    await open();
    const pressed = listen.mock.calls.at(-1)![1];
    act(() => void (pressed as () => void)());
    expect(await screen.findByText('Other')).toBeTruthy();
    expect(screen.queryByText('Add')).toBeNull();
    listen.mockRestore();
  });

  it('closes before going somewhere else after saving', async () => {
    await open();
    act(() => leave(() => router.dismissTo('/')));
    expect(await screen.findByText('Home')).toBeTruthy();
  });

  it('leaves ordinary screens to go back at once', async () => {
    await open();
    act(() => goBackOr('/'));
    await screen.findByText('Other');
    // The circle's way of closing is gone with its screen.
    const go = jest.fn();
    act(() => leave(go));
    expect(go).toHaveBeenCalledTimes(1);
  });
});
