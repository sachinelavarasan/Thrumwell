import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import FoodTab from '@/app/(tabs)/food';
import AddFoodScreen from '@/app/food/add';
import { todayLocal } from '@/features/food/format';

import { createTestDatabase, createWrapper } from './render';

type Handler = (e: unknown) => void;
const mockSpeech = {
  handlers: new Map<string, Handler>(),
  granted: true,
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
};
jest.mock('@/services/speech', () => ({
  canSpeak: true,
  speech: {
    isRecognitionAvailable: () => true,
    requestPermissionsAsync: async () => ({ granted: mockSpeech.granted }),
    addListener: (name: string, fn: Handler) => {
      mockSpeech.handlers.set(name, fn);
      return { remove: () => mockSpeech.handlers.delete(name) };
    },
    start: () => mockSpeech.start(),
    stop: () => mockSpeech.stop(),
    abort: () => mockSpeech.abort(),
  },
}));

const emit = (name: string, e: unknown = {}) => act(() => mockSpeech.handlers.get(name)?.(e));
const say = (text: string) => {
  emit('start');
  emit('result', { results: [{ transcript: text }] });
  emit('end');
};
const open = async () => {
  const h = createTestDatabase();
  renderRouter({ '(tabs)/food': FoodTab, 'food/add': AddFoodScreen }, { initialUrl: '/food/add?voice=1&meal=lunch', wrapper: createWrapper(h).Wrapper });
  await screen.findByText('Say what you ate');
  return h;
};

beforeEach(() => {
  mockSpeech.handlers.clear();
  mockSpeech.granted = true;
  jest.clearAllMocks();
});

describe('adding food by voice', () => {
  it('listens, shows what it understood, and logs only after a look', async () => {
    const h = await open();
    await waitFor(() => expect(mockSpeech.start).toHaveBeenCalledTimes(1));
    say('two idlis and sambar for breakfast');

    expect(await screen.findByText('Breakfast · Today')).toBeTruthy();
    expect(h.repositories.diary.day(todayLocal()).totals.calories).toBe(0);
    fireEvent.press(screen.getByRole('button', { name: /^Add 2 foods/ }));
    await waitFor(() => {
      const items = h.repositories.diary.day(todayLocal()).meals.find((m) => m.mealType === 'breakfast')!.logs.flatMap((l) => l.items);
      expect(items.map((i) => [i.name, i.quantity])).toEqual([['Idli', 2], ['Sambar', 1]]);
    });
  });

  it('says what it could not find', async () => {
    await open();
    await waitFor(() => expect(mockSpeech.start).toHaveBeenCalled());
    say('one pizza and one idli');
    expect(await screen.findByText('Not found: pizza. Close this to search for it.')).toBeTruthy();
  });

  it('with nothing recognised, puts it in the search', async () => {
    await open();
    await waitFor(() => expect(mockSpeech.start).toHaveBeenCalled());
    say('pizza');
    expect(await screen.findByText('No food found')).toBeTruthy();
    expect(screen.getByLabelText('Search foods').props.value).toBe('pizza');
  });

  it('explains silence and a refused microphone', async () => {
    await open();
    await waitFor(() => expect(mockSpeech.start).toHaveBeenCalled());
    emit('end');
    expect(await screen.findByText(/^Didn’t catch that/)).toBeTruthy();
    mockSpeech.granted = false;
    fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/^Allow the microphone/)).toBeTruthy();
    expect(mockSpeech.start).toHaveBeenCalledTimes(1);
  });

  it('turns the microphone off when closed', async () => {
    await open();
    await waitFor(() => expect(mockSpeech.start).toHaveBeenCalled());
    fireEvent.press(screen.getAllByRole('button', { name: 'Close' })[0]!);
    expect(mockSpeech.abort).toHaveBeenCalled();
    expect(mockSpeech.handlers.size).toBe(0);
  });
});
