import { describe, expect, it } from '@jest/globals';
import { estimateCardioCalories, estimateStrengthCalories, suggestPlan } from '@thrumwell/nutrition-core';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import ActivityScreen from '@/app/(tabs)/activity';
import ExerciseDetailScreen from '@/app/exercise/[exerciseId]';
import ExerciseLibraryScreen from '@/app/exercise/index';
import WorkoutDetailScreen from '@/app/workout/[workoutId]';
import CardioWorkoutScreen from '@/app/workout/cardio';
import NewWorkoutScreen from '@/app/workout/new';
import StrengthWorkoutScreen from '@/app/workout/strength';
import { eatenAtFor, shiftDate, todayLocal } from '@/features/food/format';

import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/activity': ActivityScreen,
  'workout/new': NewWorkoutScreen,
  'workout/strength': StrengthWorkoutScreen,
  'workout/cardio': CardioWorkoutScreen,
  'workout/[workoutId]': WorkoutDetailScreen,
  'exercise/index': ExerciseLibraryScreen,
  'exercise/[exerciseId]': ExerciseDetailScreen,
};

const BENCH = 'ex:bench_press';

function onboardedDb() {
  const handle = createTestDatabase();
  const birthYear = new Date().getFullYear() - 30;
  const body = { sex: 'male' as const, birthYear, heightCm: 180, activityLevel: 'moderate' as const };
  const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'cut' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', ...body },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'suggested' },
    weightKg: 80,
  });
  return handle;
}

type Handle = ReturnType<typeof onboardedDb>;

function logBench(handle: Handle, sets: [number, number][], localDate = shiftDate(todayLocal(), -3)) {
  return handle.repositories.workouts.createStrength({
    startedAt: eatenAtFor(localDate),
    bodyweightKg: 80,
    exercises: [{ exerciseId: BENCH, sets: sets.map(([reps, weightKg]) => ({ reps, weightKg })) }],
  });
}

async function pickExercise(search: string, name: string) {
  fireEvent.press(await screen.findByRole('button', { name: /Add exercise/ }));
  fireEvent.changeText(await screen.findByLabelText('Search exercises'), search);
  fireEvent.press(await screen.findByText(name));
}

describe('strength logging', () => {
  it('logs exercises and sets with a local estimate, then shows the workout', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    const router = renderRouter(routes, { initialUrl: '/workout/strength', wrapper: Wrapper });

    await pickExercise('bench', 'Bench press (barbell)');
    fireEvent.changeText(await screen.findByLabelText('Bench press (barbell) set 1 reps'), '8');
    fireEvent.changeText(screen.getByLabelText('Bench press (barbell) set 1 weight (kg)'), '60');
    fireEvent.press(screen.getByRole('button', { name: /Add set/ }));
    // New set copies the previous one.
    expect(screen.getByLabelText('Bench press (barbell) set 2 reps').props.value).toBe('8');
    fireEvent.changeText(screen.getByLabelText('Bench press (barbell) set 2 weight (kg)'), '65');

    await pickExercise('push', 'Push-up');
    fireEvent.changeText(await screen.findByLabelText('Push-up set 1 reps'), '15');
    fireEvent.changeText(screen.getByLabelText('Duration (optional)'), '40');

    const expected = estimateStrengthCalories(
      [
        {
          sets: [
            { reps: 8, weightKg: 60 },
            { reps: 8, weightKg: 65 },
          ],
        },
        { sets: [{ reps: 15, weightKg: 0 }] },
      ],
      80,
      40,
    ).kcal;
    expect(screen.getByLabelText(`Estimated ${expected} kilocalories burned`)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
    expect(await screen.findByText('8 reps × 65 kg')).toBeTruthy();
    expect(screen.getByText('15 reps · bodyweight')).toBeTruthy();
    expect(router.getPathname()).toMatch(/^\/workout\//);

    const day = handle.repositories.activity.day(todayLocal());
    expect(day).toMatchObject({ workouts: 1, workoutMinutes: 40, burnedKcal: expected });
  });

  it('stores lb entries as kg and shows them back in lb', async () => {
    const handle = onboardedDb();
    handle.repositories.settings.set('weightUnit', 'lb');
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/workout/strength', wrapper: Wrapper });

    await pickExercise('bench', 'Bench press (barbell)');
    fireEvent.changeText(await screen.findByLabelText('Bench press (barbell) set 1 reps'), '5');
    fireEvent.changeText(screen.getByLabelText('Bench press (barbell) set 1 weight (lb)'), '135');
    fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));

    expect(await screen.findByText('5 reps × 135 lb')).toBeTruthy();
    const w = handle.repositories.workouts.recent(1)[0]!;
    expect(handle.repositories.workouts.get(w.id)!.blocks[0]!.sets[0]!.weightKg).toBe(61.235);
  });

  it('requires at least one set and validates reps', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/workout/strength', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Save workout' }));
    expect(await screen.findByText('Add an exercise with at least one set of reps.')).toBeTruthy();

    await pickExercise('squat', 'Squat (barbell)');
    fireEvent.changeText(await screen.findByLabelText('Squat (barbell) set 1 reps'), '5.5');
    fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
    expect(await screen.findByText('Set 1: Reps must be a whole number')).toBeTruthy();
  });

  it('prefills from the last session and celebrates a new record', async () => {
    const handle = onboardedDb();
    logBench(handle, [
      [5, 60],
      [5, 60],
    ]);
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/workout/strength', wrapper: Wrapper });

    await pickExercise('bench', 'Bench press (barbell)');
    expect((await screen.findByLabelText('Bench press (barbell) set 2 weight (kg)')).props.value).toBe('60');
    fireEvent.changeText(screen.getByLabelText('Bench press (barbell) set 1 weight (kg)'), '70');
    fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));

    expect(await screen.findByText('New personal records!')).toBeTruthy();
    expect(screen.getByLabelText('Personal record: Heaviest')).toBeTruthy();
  });

  it('creates a custom exercise from the picker', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/workout/strength', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: /Add exercise/ }));
    fireEvent.changeText(await screen.findByLabelText('Search exercises'), 'Landmine press');
    fireEvent.press(await screen.findByRole('button', { name: /Create “Landmine press”/ }));
    fireEvent.press(screen.getByRole('radio', { name: 'Shoulders' }));
    fireEvent.press(screen.getByRole('button', { name: 'Create and add' }));

    expect(await screen.findByLabelText('Landmine press set 1 reps')).toBeTruthy();
    expect(handle.repositories.exercises.search('landmine')[0]).toMatchObject({ category: 'shoulders', isCustom: true });
  });
});

describe('cardio logging', () => {
  it('logs a run with distance and heart rate', async () => {
    const handle = onboardedDb();
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/workout/cardio', wrapper: Wrapper });

    fireEvent.press(await screen.findByText('Walking'));
    fireEvent.changeText(await screen.findByLabelText('Search exercises'), 'run');
    fireEvent.press(await screen.findByText('Running'));
    fireEvent.changeText(screen.getByLabelText('Duration'), '30');
    fireEvent.changeText(screen.getByLabelText('Distance (optional)'), '5');
    fireEvent.changeText(screen.getByLabelText('Average heart rate (optional)'), '150');
    expect(screen.getByText('Pace 6:00 /km')).toBeTruthy();

    const kcal = estimateCardioCalories({ activity: 'running', intensity: 'moderate', minutes: 30, bodyweightKg: 80 });
    expect(screen.getByLabelText(`Estimated ${kcal} kilocalories burned`)).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Vigorous' }));
    const vigorous = estimateCardioCalories({ activity: 'running', intensity: 'vigorous', minutes: 30, bodyweightKg: 80 });
    expect(screen.getByLabelText(`Estimated ${vigorous} kilocalories burned`)).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Save workout' }));
    expect(await screen.findByLabelText('Pace: 6:00 /km')).toBeTruthy();
    expect(screen.getByLabelText('Avg heart rate: 150 bpm')).toBeTruthy();
    expect(handle.repositories.activity.day(todayLocal()).burnedKcal).toBe(vigorous);
  });

  it('shows a tracked session read-only: no Edit, but it can be deleted', async () => {
    const handle = onboardedDb();
    const run = handle.repositories.exercises.list({ kind: 'cardio' }).find((e) => e.metKey === 'running' && !e.isCustom)!;
    const id = handle.repositories.workouts.createCardio(
      {
        startedAt: eatenAtFor(todayLocal()),
        exerciseId: run.id,
        intensity: 'moderate',
        durationMin: 12,
        distanceKm: 2.1,
        bodyweightKg: 80,
      },
      'tracked',
      [[{ lat: 13, lon: 80, t: 0 }, { lat: 13.01, lon: 80.005, t: 600_000 }]],
    );
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/workout/${id}`, wrapper: Wrapper });

    expect(await screen.findByText(/Tracked live with GPS/)).toBeTruthy();
    expect(await screen.findByText('Route')).toBeTruthy();
    expect(screen.getByRole('image', { name: /Route map/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit workout' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete workout' })).toBeTruthy();
  });

  it('requires a duration', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/workout/cardio', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Save workout' }));
    expect(await screen.findByText('Enter how long you exercised')).toBeTruthy();
  });
});

describe('history', () => {
  it('activity tab: last run with route, pace by kilometre, distances and this week', async () => {
    const handle = onboardedDb();
    const run = (daysAgo: number, distanceKm: number, route?: { lat: number; lon: number; t: number }[][]) =>
      handle.repositories.workouts.createCardio(
        {
          startedAt: eatenAtFor(shiftDate(todayLocal(), -daysAgo)),
          exerciseId: 'ex:running',
          intensity: 'moderate',
          durationMin: 13,
          distanceKm,
          bodyweightKg: 80,
        },
        route ? 'tracked' : 'manual',
        route,
      );
    run(9, 2);
    const t0 = eatenAtFor(todayLocal());
    // A zigzag every ~100 m, so the saved route keeps its points; the second half is quicker.
    let t = t0;
    const points = Array.from({ length: 23 }, (_, i) => {
      if (i > 0) t += (i <= 11 ? 36 : 30) * 1000;
      return { lat: 13 + i * 0.0009, lon: 80 + (i % 2) * 0.0002, t };
    });
    const id = run(0, 2.25, [points]);
    const { Wrapper } = createWrapper(handle);
    const router = renderRouter(routes, { initialUrl: '/activity', wrapper: Wrapper });

    expect(await screen.findByText('Longest yet')).toBeTruthy();
    expect(screen.getByLabelText('Distance: 2.25 km')).toBeTruthy();
    expect(await screen.findByRole('image', { name: /Route map/ })).toBeTruthy();
    // Its own card, so it isn't listed a second time.
    expect(screen.queryByText("Today's workouts")).toBeNull();

    fireEvent.press(screen.getByRole('radio', { name: 'Week' }));
    expect(await screen.findByLabelText('Workouts: 1')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Month' }));
    expect(await screen.findByLabelText(/^Last 2 runs: .* 2 km, .* 2.25 km$/)).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Today' }));
    fireEvent.press(await screen.findByRole('button', { name: /your longest run yet/ }));
    await waitFor(() => expect(router.getPathname()).toBe(`/workout/${id}`));
    expect(await screen.findByText('Pace by kilometre')).toBeTruthy();
    expect(screen.getByText(/Your fastest was kilometre 2/)).toBeTruthy();
  });

  it('activity tab: a run logged by hand shows no route, time of day or splits', async () => {
    const handle = onboardedDb();
    handle.repositories.workouts.createCardio({
      startedAt: eatenAtFor(todayLocal()),
      exerciseId: 'ex:running',
      intensity: 'moderate',
      durationMin: 30,
      distanceKm: 5,
      bodyweightKg: 80,
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/activity', wrapper: Wrapper });
    expect(await screen.findByRole('button', { name: 'Run, Today' })).toBeTruthy();
    expect(screen.getByLabelText('Pace: 6:00 /km')).toBeTruthy();
    for (const absent of ['Longest yet', 'Pace by kilometre', 'Run distance']) expect(screen.queryByText(absent)).toBeNull();
    expect(screen.queryByRole('image', { name: /Route map/ })).toBeNull();

  });

  it('Month: shows the calendar and workouts; opens, edits and deletes', async () => {
    const handle = onboardedDb();
    const id = logBench(handle, [[5, 60]], todayLocal());
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/activity', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('radio', { name: 'Month' }));

    fireEvent.press(await screen.findByRole('button', { name: 'Today, has workouts' }));
    expect(screen.getByRole('button', { name: 'Whole month' })).toBeTruthy();
    fireEvent.press(await screen.findByText('Bench press (barbell)'));
    expect(await screen.findByText('5 reps × 60 kg')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Edit workout' }));
    fireEvent.changeText(await screen.findByLabelText('Bench press (barbell) set 1 reps'), '6');
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('6 reps × 60 kg')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Delete workout' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(handle.repositories.workouts.get(id)).toBeNull());
    // The test router rebuilds the tab when going back, so pick the day again.
    fireEvent.press(await screen.findByRole('radio', { name: 'Month' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Today' }));
    expect(await screen.findByText('No workouts on this day.')).toBeTruthy();
  });

  it('Week and Month: older periods list their own workouts', async () => {
    const handle = onboardedDb();
    handle.repositories.workouts.createCardio({
      startedAt: eatenAtFor(shiftDate(todayLocal(), -7)),
      exerciseId: 'ex:cycling',
      intensity: 'light',
      durationMin: 45,
      bodyweightKg: 80,
    });
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: '/activity', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('radio', { name: 'Week' }));
    expect(await screen.findByText('No workouts this week.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Previous week' }));
    expect(await screen.findByText('Cycling')).toBeTruthy();
    expect(screen.getByLabelText('Time: 45 min')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Month' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Previous month' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Previous month' }));
    expect(await screen.findByText(/^No workouts in /)).toBeTruthy();
  });

  it('opens the strength or cardio editor from the chooser', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    const router = renderRouter(routes, { initialUrl: '/workout/new', wrapper: Wrapper });
    fireEvent.press(await screen.findByText('Cardio'));
    await waitFor(() => expect(router.getPathname()).toBe('/workout/cardio'));
  });
});

describe('exercise history', () => {
  it('shows records and sessions for an exercise', async () => {
    const handle = onboardedDb();
    logBench(handle, [[5, 60]], shiftDate(todayLocal(), -7));
    logBench(
      handle,
      [
        [3, 70],
        [8, 55],
      ],
      shiftDate(todayLocal(), -2),
    );
    const { Wrapper } = createWrapper(handle);
    renderRouter(routes, { initialUrl: `/exercise/${BENCH}`, wrapper: Wrapper });

    expect(await screen.findByText('Personal records')).toBeTruthy();
    expect(screen.getByText('70 kg × 3')).toBeTruthy();
    expect(screen.getByText('Best volume')).toBeTruthy();
    expect(screen.getByText('2 sets · 11 reps · top 70 kg × 3')).toBeTruthy();
    expect(screen.getByLabelText(/^2 sessions\. Latest 70 kg\./)).toBeTruthy();
  });

  it('searches the library', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/exercise', wrapper: Wrapper });
    fireEvent.changeText(await screen.findByLabelText('Search exercises'), 'deadlift');
    expect(await screen.findByText('Romanian deadlift')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Cardio' }));
    expect(await screen.findByText('No matches. Create it as a custom exercise below.')).toBeTruthy();
  });
});
