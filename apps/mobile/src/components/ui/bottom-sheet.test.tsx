import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Modal } from 'react-native';
import { State, type PanGesture } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/theme/theme-provider';

import { BottomSheet } from './bottom-sheet';
import { AppText } from './text';

const METRICS = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 24, bottom: 16, left: 0, right: 0 } };
const wrapper = ({ children }: { children: ReactNode }) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <ThemeProvider>{children}</ThemeProvider>
  </SafeAreaProvider>
);
const sheet = (visible: boolean, onClose: () => void) => (
  <BottomSheet visible={visible} title="Pick a day" onClose={onClose}>
    <AppText>Body</AppText>
  </BottomSheet>
);

describe('BottomSheet', () => {
  it('shows its content only while open', () => {
    const { rerender } = render(sheet(false, jest.fn()), { wrapper });
    expect(screen.queryByText('Body')).toBeNull();
    rerender(sheet(true, jest.fn()));
    expect(screen.getByRole('header', { name: 'Pick a day' })).toBeTruthy();
    expect(screen.getByText('Body')).toBeTruthy();
    rerender(sheet(false, jest.fn()));
    expect(screen.queryByText('Body')).toBeNull();
  });

  it('closes from the button and from the Android back gesture', () => {
    const onClose = jest.fn();
    render(sheet(true, onClose), { wrapper });
    fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes on a long drag down, and stays open after a short one', () => {
    const onClose = jest.fn();
    render(sheet(true, onClose), { wrapper });
    const drag = (translationY: number) =>
      fireGestureHandler<PanGesture>(getByGestureTestId('sheet-drag') as PanGesture, [
        { state: State.BEGAN, translationY: 0 },
        { state: State.ACTIVE, translationY: 10 },
        { translationY },
        { state: State.END, translationY, velocityY: 0 },
      ]);
    drag(40);
    expect(onClose).not.toHaveBeenCalled();
    drag(200);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
