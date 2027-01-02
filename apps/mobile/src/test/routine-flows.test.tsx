import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Linking, Platform } from 'react-native';
import { suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import ActivityScreen from '@/app/(tabs)/activity';
import WorkoutDetailScreen from '@/app/workout/[workoutId]';
import RoutineScreen from '@/app/workout/routine';
import RoutinesScreen from '@/app/workout/routines';
import StrengthWorkoutScreen from '@/app/workout/strength';
import { eatenAtFor, shiftDate, todayLocal } from '@/features/food/format';

import { notif, resetNotifications } from './mocks/expo-notifications';
import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/activity': ActivityScreen,
  'workout/routines': RoutinesScreen,
  'workout/routine': RoutineScreen,
  'workout/strength': StrengthWorkoutScreen,
  'workout/[workoutId]': WorkoutDetailScreen,
};
const BENCH = 'ex:bench_press';
const NAME = 'Bench press (barbell)';

function setup() {
  const handle = createTestDatabase();
  const body = { sex: 'male' as const, birthYear: new Date().getFullYear() - 30, heightCm: 180, activityLevel: 'moderate' as const };
  const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'cut' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', ...body },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
    weightKg: 80,
  });
  return handle;
}
type Handle = ReturnType<typeof setup>;

const benchRoutine = (h: Handle) =>
  h.repositories.routines.save({ name: 'Day A', items: [{ exerciseId: BENCH, sets: 2, repsMin: 8, repsMax: 10, restSec: 120 }] });
const logBench = (h: Handle, sets: [number, number][]) =>
  h.repositories.workouts.createStrength({
    startedAt: eatenAtFor(shiftDate(todayLocal(), -3)),
    title: 'Bench day',
    bodyweightKg: 80,
    exercises: [{ exerciseId: BENCH, sets: sets.map(([reps, weightKg]) => ({ reps, weightKg })) }],
  });
const open = (h: Handle, initialUrl: string) => renderRouter(routes, { initialUrl, wrapper: createWrapper(h).Wrapper });
const tick = async (n: number) => fireEvent.press(await screen.findByRole('checkbox', { name: `${NAME} set ${n} done` }));
const restNotice = () => notif.scheduled.find((n) => n.identifier === 'rest-timer');

beforeEach(resetNotifications);
afterEach(() => {
  jest.restoreAllMocks();
});

describe('routines', () => {
  it('saves a ready-made routine after reordering it', async () => {
    const h = setup();
    open(h, '/workout/routines');
    fireEvent.press(await screen.findByText('Push'));
    fireEvent.press(await screen.findByRole('button', { name: 'Move Overhead press (barbell) up' }));
    fireEvent.press(screen.getByRole('button', { name: 'Increase overhead press (barbell) sets' }));
    fireEvent.press(screen.getByRole('button', { name: 'Save routine' }));
    expect(await screen.findByRole('button', { name: 'Start Push' })).toBeTruthy();
    const items = h.repositories.routines.list()[0]!.items;
    expect(items[0]).toMatchObject({ exerciseId: 'ex:overhead_press', sets: 4 });
    expect(items[1]!.exerciseId).toBe(BENCH);
  });

  it('needs a name and an exercise', async () => {
    const h = setup();
    open(h, '/workout/routine');
    fireEvent.press(await screen.findByRole('button', { name: 'Save routine' }));
    expect(await screen.findByText('Enter a name')).toBeTruthy();
    expect(screen.getByText('Add at least one exercise.')).toBeTruthy();
    expect(h.repositories.routines.list()).toEqual([]);
  });

  it('makes one from a finished workout, which stays as it was', async () => {
    const h = setup();
    const id = logBench(h, [[10, 60], [8, 60]]);
    const before = h.repositories.workouts.get(id);
    open(h, `/workout/${id}`);
    fireEvent.press(await screen.findByRole('button', { name: /Save as routine/ }));
    expect((await screen.findByLabelText('Name')).props.value).toBe('Bench day');
    fireEvent.press(screen.getByRole('button', { name: 'Save routine' }));
    await waitFor(() => expect(h.repositories.routines.list()).toMatchObject([{ items: [{ sets: 2, repsMin: 8, repsMax: 10 }] }]));
    expect(h.repositories.workouts.get(id)).toEqual(before);
  });
});

describe('workout from a routine', () => {
  it('compares, suggests, times the rest and saves only ticked sets', async () => {
    const h = setup();
    logBench(h, [[10, 60], [10, 60]]);
    const routineId = benchRoutine(h);
    open(h, `/workout/strength?routineId=${routineId}`);

    expect(await screen.findByText('Last time: 60 kg × 10, 10')).toBeTruthy();
    expect(screen.getByText('Target: 2 × 8–10 · rest 120 s')).toBeTruthy();
    expect(screen.getByLabelText(`${NAME} set 1 weight (kg)`).props.value).toBe('60');
    fireEvent.press(screen.getByRole('button', { name: 'Use 62.5 kg' }));
    expect(screen.getByLabelText(`${NAME} set 2 weight (kg)`).props.value).toBe('62.5');

    await tick(1);
    expect(await screen.findByText('2:00')).toBeTruthy();
    expect(screen.getByText(`Next: ${NAME}, set 2`)).toBeTruthy();
    await waitFor(() => expect(restNotice()).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: '+15 s' }));
    expect(await screen.findByText('2:15')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(restNotice()).toBeUndefined());

    fireEvent.press(screen.getByRole('button', { name: 'Finish workout' }));
    expect(await screen.findByText('1 set isn’t ticked and won’t be saved.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(await screen.findByText('8 reps × 62.5 kg')).toBeTruthy();
    expect(h.repositories.workouts.recent(1)[0]).toMatchObject({ title: 'Day A', setCount: 1 });
    expect(h.repositories.routines.live()).toBeNull();
    expect(h.repositories.routines.get(routineId)!.lastUsedAt).not.toBeNull();
  });

  it('refuses to tick a set without reps, and to finish without a tick', async () => {
    const h = setup();
    open(h, `/workout/strength?routineId=${benchRoutine(h)}`);
    fireEvent.changeText(await screen.findByLabelText(`${NAME} set 1 reps`), '');
    await tick(1);
    expect(await screen.findByText('Set 1: Enter reps')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Finish workout' }));
    expect(await screen.findByText('Tick the sets you did first.')).toBeTruthy();
    expect(h.repositories.workouts.recent(1)).toEqual([]);
  });

  it('picks up where it was after the app was closed', async () => {
    const h = setup();
    const first = open(h, `/workout/strength?routineId=${benchRoutine(h)}`);
    await tick(1);
    expect(await screen.findByText(`Next: ${NAME}, set 2`)).toBeTruthy();
    first.unmount();

    open(h, '/activity');
    fireEvent.press(await screen.findByText('Resume workout'));
    expect((await screen.findByRole('checkbox', { name: `${NAME} set 1 done` })).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText(`Next: ${NAME}, set 2`)).toBeTruthy();
  });

  it('asks before another workout replaces an unfinished one', async () => {
    const h = setup();
    const id = benchRoutine(h);
    const first = open(h, `/workout/strength?routineId=${id}`);
    await screen.findByRole('button', { name: 'Finish workout' });
    first.unmount();
    open(h, '/workout/routines');
    expect(await screen.findByText('Resume workout')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Start without a routine' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Discard and start' }));
    await waitFor(() => expect(h.repositories.routines.live()).toMatchObject({ routineId: null, blocks: [] }));
  });

  it('points to the alarm setting once, from Android 14', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    const sendIntent = jest.spyOn(Linking, 'sendIntent').mockResolvedValue(undefined);
    const h = setup();
    open(h, `/workout/strength?routineId=${benchRoutine(h)}`);
    fireEvent.press(await screen.findByRole('button', { name: 'Open settings' }));
    expect(sendIntent).toHaveBeenCalledWith('android.settings.REQUEST_SCHEDULE_EXACT_ALARM');
    await waitFor(() => expect(screen.queryByText('Get rest alerts on time')).toBeNull());
    expect(h.repositories.settings.get('alarmTipSeen')).toBe(true);
  });

  it('discards on request', async () => {
    const h = setup();
    open(h, `/workout/strength?routineId=${benchRoutine(h)}`);
    fireEvent.press(await screen.findByRole('button', { name: 'Discard workout' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(h.repositories.routines.live()).toBeNull());
    expect(h.repositories.workouts.recent(1)).toEqual([]);
  });
});
