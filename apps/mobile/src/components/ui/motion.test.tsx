import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import * as Reanimated from 'react-native-reanimated';

import { ThemeProvider } from '@/theme/theme-provider';

import { AnimatedNumber, Collapse, Duration } from './motion';

/** The rest of the suite runs with reduced motion; these run with motion on. */
jest.mock('react-native-reanimated', () => ({
  ...(jest.requireActual('react-native-reanimated') as object),
  __esModule: true,
  useReducedMotion: jest.fn(() => false),
}));

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(Reanimated.useReducedMotion).mockReturnValue(false);
});
afterEach(() => {
  jest.useRealTimers();
});

const number = (value: number) => (
  <ThemeProvider>
    <AnimatedNumber testID="n" value={value} />
  </ThemeProvider>
);
const shown = () => Number(screen.getByTestId('n').props.children);

describe('AnimatedNumber', () => {
  it('shows the first value at once, counts to the next and lands exactly on it', async () => {
    await render(number(2150));
    expect(shown()).toBe(2150);
    await screen.rerender(number(1950));
    await act(async () => void jest.advanceTimersByTime(Duration.content / 3));
    expect(shown()).toBeGreaterThan(1950);
    expect(shown()).toBeLessThan(2150);
    await act(async () => void jest.advanceTimersByTime(Duration.content * 2));
    expect(shown()).toBe(1950);
  });

  it('changes at once with reduced motion', async () => {
    jest.mocked(Reanimated.useReducedMotion).mockReturnValue(true);
    await render(number(10));
    await screen.rerender(number(20));
    expect(shown()).toBe(20);
  });
});

describe('Collapse', () => {
  const box = (open: boolean) => (
    <Collapse open={open}>
      <Text>Inside</Text>
    </Collapse>
  );

  it('keeps its content until it has closed, and stays if reopened midway', async () => {
    await render(box(false));
    expect(screen.queryByText('Inside')).toBeNull();
    await screen.rerender(box(true));
    await fireEvent(screen.getByText('Inside').parent!, 'layout', { nativeEvent: { layout: { height: 80 } } });

    await screen.rerender(box(false));
    await act(async () => void jest.advanceTimersByTime(Duration.content / 2));
    expect(screen.getByText('Inside')).toBeTruthy();
    await screen.rerender(box(true));
    await act(async () => void jest.advanceTimersByTime(Duration.content * 2));
    expect(screen.getByText('Inside')).toBeTruthy();

    await screen.rerender(box(false));
    await act(async () => void jest.advanceTimersByTime(Duration.content * 2));
    expect(screen.queryByText('Inside')).toBeNull();
  });
});
