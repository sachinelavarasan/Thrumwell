import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme/theme-provider';

import { ErrorToast, hideToast, showToast, ToastHost } from './toast';

const mockBuzz = jest.fn();
jest.mock('@/services/haptics', () => ({ buzz: (k: string) => mockBuzz(k) }));

const host = (extra: React.ReactNode = null) => (
  <ThemeProvider>
    {extra}
    <ToastHost />
  </ThemeProvider>
);

beforeEach(() => {
  jest.useFakeTimers();
  mockBuzz.mockClear();
});
afterEach(() => {
  act(() => hideToast());
  jest.useRealTimers();
});

describe('toast', () => {
  it('shows one at a time, buzzes, and leaves by itself', () => {
    render(host());
    act(() => showToast({ type: 'success', text1: 'First' }));
    act(() => void jest.advanceTimersByTime(1500));
    act(() => showToast({ type: 'success', text1: 'Second' }));
    expect(screen.queryByText('First')).toBeNull();
    // The first one's timer must not take the second away.
    act(() => void jest.advanceTimersByTime(1500));
    expect(screen.getByText('Second')).toBeTruthy();
    act(() => void jest.advanceTimersByTime(600));
    expect(screen.queryByText('Second')).toBeNull();
    expect(mockBuzz.mock.calls).toEqual([['success'], ['success']]);
  });

  it('runs its action once and closes', () => {
    const onPress = jest.fn();
    render(host());
    act(() => showToast({ type: 'error', text1: 'Not set up', action: { label: 'Set up', onPress } }));
    fireEvent.press(screen.getByRole('button', { name: 'Set up' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Not set up')).toBeNull();
  });

  it('shows a failure each time it happens', () => {
    const failed = <ErrorToast title="Couldn't save" message="Try again." />;
    const view = render(host());
    view.rerender(host(failed));
    expect(screen.getByText("Couldn't save")).toBeTruthy();
    view.rerender(host());
    view.rerender(host(failed));
    expect(mockBuzz.mock.calls).toEqual([['error'], ['error']]);
  });
});
