import { describe, expect, it } from '@jest/globals';
import { bodyweightEntries, itemFromFood, seedExerciseId, seedFoodId, targetHistory, weekStartOf } from '@thrumwell/db';
import { bmi, suggestPlan, weightTrend } from '@thrumwell/nutrition-core';
import { render } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import ProgressScreen from '@/app/(tabs)/progress';
import LogMeasurementsScreen from '@/app/measurements/log';
import CustomReportScreen from '@/app/reports/custom';
import DailyReportScreen from '@/app/reports/day';
import MonthlyReportScreen from '@/app/reports/month';
import WeeklyReportScreen from '@/app/reports/week';
import WeightHistoryScreen from '@/app/weight/history';
import LogWeightScreen from '@/app/weight/log';
import WorkoutDetailScreen from '@/app/workout/[workoutId]';
import { eatenAtFor, shiftDate, todayLocal } from '@/features/food/format';
import { periodLabel, weekLabel } from '@/features/progress/format';
import { WeekReviewPrompt } from '@/features/progress/week-review';

import { fsMock, resetFileSystem } from './mocks/expo-file-system';
import { resetSharing, shareMock } from './mocks/sharing';
import { createTestDatabase, createWrapper } from './render';

const routes = {
  '(tabs)/progress': ProgressScreen,
  'weight/history': WeightHistoryScreen,
  'weight/log': LogWeightScreen,
  'measurements/log': LogMeasurementsScreen,
  'reports/day': DailyReportScreen,
  'reports/week': WeeklyReportScreen,
  'reports/month': MonthlyReportScreen,
  'reports/custom': CustomReportScreen,
  'workout/[workoutId]': WorkoutDetailScreen,
};

const today = todayLocal();
const body = {
  sex: 'male' as const,
  birthYear: new Date().getFullYear() - 30,
  heightCm: 180,
  activityLevel: 'moderate' as const,
};

function onboardedDb() {
  const handle = createTestDatabase();
  const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'cut' });
  handle.repositories.profile.completeOnboarding({
    profile: { name: 'Ravi', ...body },
    goal: { goalType: 'cut', startWeightKg: 80, targetWeightKg: 74, ...plan, targetsSource: 'custom' },
    weightKg: 80,
    now: new Date(eatenAtFor(shiftDate(today, -60))),
  });
  return handle;
}
type Handle = ReturnType<typeof onboardedDb>;

const weigh = (h: Handle, daysAgo: number, kg: number) =>
  h.repositories.body.logWeight({ weightKg: kg, measuredAt: eatenAtFor(shiftDate(today, -daysAgo)) });

function eat(h: Handle, localDate: string, slug = 'idli', qty = 3) {
  const item = itemFromFood(h.repositories.foods.get(seedFoodId(slug))!, qty, 'piece');
  h.repositories.diary.addEntry({
    localDate,
    eatenAt: eatenAtFor(localDate),
    mealType: 'breakfast',
    source: 'manual',
    items: [item],
  });
  return item;
}

/** gifted-charts only draws after layout; give charts a width so they render. */
function layoutCharts() {
  for (const el of screen.queryAllByRole('image')) {
    fireEvent(el, 'layout', { nativeEvent: { layout: { width: 320, height: 160, x: 0, y: 0 } } });
  }
}

describe('Progress tab', () => {
  it('shows the weight trend, BMI, goal progress, the week and links', async () => {
    const h = onboardedDb();
    [80, 79.4, 79.6, 78.8, 78.2, 78.4, 77.6].forEach((kg, i) => weigh(h, 42 - i * 7, kg));
    eat(h, today);
    const trend = weightTrend(h.repositories.body.between('0000-00-00', today));
    const last = trend[trend.length - 1]!.trendKg;
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/progress', wrapper: Wrapper });

    const summary = await screen.findByRole('button', { name: new RegExp(`^Trend weight ${last} kg, −.* kg in 30 days$`) });
    const progress = Math.round(((80 - last) / 6) * 100);
    expect(screen.getByLabelText(`Goal ${progress}% complete`)).toBeTruthy();
    expect(screen.getByLabelText('Days logged: 1/' + String(dayIndexInWeek() + 1))).toBeTruthy();

    fireEvent.press(summary);
    expect(await screen.findByLabelText(`Trend: ${last} kg`)).toBeTruthy();
    expect(screen.getByLabelText(`Healthy range: BMI ${bmi(last, 180)}`)).toBeTruthy();
    expect(screen.getByLabelText(`Goal ${progress}% complete`)).toBeTruthy();
    layoutCharts();
    expect(screen.getByText(/Goal: 74 kg/)).toBeTruthy();
    // The newest five readings, newest first.
    expect(screen.getByText('77.6 kg')).toBeTruthy();
    expect(screen.queryByText('79.4 kg')).toBeNull();
    fireEvent.press(screen.getByRole('radio', { name: '7 days' }));
    expect(await screen.findByText(/Only 1 weigh-in in the last 7 days/)).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Overview' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Weekly report' }));
    expect(await screen.findByText(weekLabel(weekStartOf(today)))).toBeTruthy();
  });

  it('shows a pattern, measurement changes and milestones from real data', async () => {
    const h = onboardedDb();
    // Eight finished days: workout days have more food, so more protein.
    for (let ago = 1; ago <= 8; ago++) {
      const date = shiftDate(today, -ago);
      eat(h, date, 'idli', ago % 2 ? 6 : 3);
      if (ago % 2) {
        h.repositories.workouts.createCardio({
          startedAt: eatenAtFor(date),
          exerciseId: seedExerciseId('running'),
          intensity: 'moderate',
          durationMin: 30,
          distanceKm: ago === 3 ? 5.2 : 3,
          bodyweightKg: 80,
        });
      }
    }
    h.repositories.body.saveMeasurement({ waistCm: 87, measuredAt: eatenAtFor(shiftDate(today, -30)) });
    h.repositories.body.saveMeasurement({ waistCm: 84, hipCm: 98, measuredAt: eatenAtFor(shiftDate(today, -1)) });
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/progress', wrapper: Wrapper });

    expect(await screen.findByText('Protein is lower on rest days')).toBeTruthy();
    expect(screen.getByText('Rest days · 4 days')).toBeTruthy();
    expect(await screen.findByLabelText('Longest run: 5.2 km')).toBeTruthy();
    expect(screen.getByLabelText('Workouts done: 4')).toBeTruthy();
    expect(screen.getByLabelText('Logged in a row: 8 days')).toBeTruthy();

    fireEvent.press(screen.getByRole('radio', { name: 'Measurements' }));
    const waist = await screen.findByRole('button', { name: 'Waist 84 cm, −3 cm' });
    expect(waist.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByLabelText('Waist from 87 cm to 84 cm over 2 measurements')).toBeTruthy();
    layoutCharts();
    expect(screen.getByText('Waist 84 cm · Hip 98 cm')).toBeTruthy();

    // One value is a fact, not a change.
    fireEvent.press(screen.getByRole('button', { name: 'Hip 98 cm, Measured once' }));
    expect(await screen.findByText(/Measure again to see a change/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Waist from/)).toBeNull();
  });

  it('is honest when empty', async () => {
    const h = createTestDatabase();
    const plan = suggestPlan({ ...body, weightKg: 80, goalType: 'maintain' });
    h.repositories.profile.completeOnboarding({
      profile: { name: 'Ravi', ...body },
      goal: { goalType: 'maintain', startWeightKg: null, targetWeightKg: null, ...plan, targetsSource: 'suggested' },
      weightKg: 80,
    });
    h.db.delete(bodyweightEntries).run();
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/progress', wrapper: Wrapper });
    expect(await screen.findByText('No weigh-ins yet')).toBeTruthy();
    expect(screen.queryByText('Milestones')).toBeNull();
    expect(screen.queryByText('A pattern in your log')).toBeNull();
    expect(screen.queryByText(/target on average/)).toBeNull();
    layoutCharts();
    fireEvent.press(screen.getByRole('radio', { name: 'Weight' }));
    expect(await screen.findByText('No weigh-ins yet')).toBeTruthy();
    fireEvent.press(screen.getByRole('radio', { name: 'Measurements' }));
    expect(await screen.findByText(/Track waist, hip/)).toBeTruthy();
  });
});

function dayIndexInWeek() {
  const start = weekStartOf(today);
  let n = 0;
  while (shiftDate(start, n) < today) n++;
  return n;
}

describe('weight history', () => {
  it('lists weigh-ins, edits one and deletes another', async () => {
    const h = onboardedDb();
    weigh(h, 20, 79);
    const { id } = weigh(h, 2, 78);
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/weight/history', wrapper: Wrapper });

    layoutCharts();
    fireEvent.press(await screen.findByText('78 kg'));
    const field = await screen.findByLabelText('Weight');
    expect(field.props.value).toBe('78');
    fireEvent.changeText(field, '77.5');
    fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('77.5 kg')).toBeTruthy();
    expect(h.repositories.body.get(id)!.weightKg).toBe(77.5);

    fireEvent.press(screen.getByText('79 kg'));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete weigh-in' }));
    fireEvent.press(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByText('79 kg')).toBeNull());
  });

  it('filters by range', async () => {
    const h = onboardedDb();
    weigh(h, 200, 82);
    weigh(h, 3, 78);
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/weight/history', wrapper: Wrapper });
    expect(await screen.findByText('78 kg')).toBeTruthy();
    expect(screen.queryByText('82 kg')).toBeNull(); // default 3 months
    fireEvent.press(screen.getByRole('radio', { name: 'All' }));
    expect(await screen.findByText('82 kg')).toBeTruthy();
  });
});

describe('measurements', () => {
  it('logs in inches, stores cm and shows change', async () => {
    const h = onboardedDb();
    h.repositories.settings.set('heightUnit', 'in');
    h.repositories.body.saveMeasurement({ waistCm: 91.44, measuredAt: eatenAtFor(shiftDate(today, -30)) });
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/progress?tab=measurements', wrapper: Wrapper });

    fireEvent.press(await screen.findByRole('button', { name: 'Measure' }));
    fireEvent.changeText(await screen.findByLabelText('Waist'), '35');
    fireEvent.changeText(screen.getByLabelText('Hip'), '2');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter 4–118 in')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Hip'), '');
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    // The test router keeps no stack, so going back opens the tab afresh.
    fireEvent.press(await screen.findByRole('radio', { name: 'Measurements' }));
    expect(await screen.findByRole('button', { name: 'Waist 35 in, −1 in' })).toBeTruthy();
    expect(h.repositories.body.latestMeasurement()!.waistCm).toBe(88.9);
  });

  it('requires at least one value', async () => {
    const { Wrapper } = createWrapper(onboardedDb());
    renderRouter(routes, { initialUrl: '/measurements/log', wrapper: Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter at least one measurement.')).toBeTruthy();
  });
});

describe('reports', () => {
  it('weekly: averages over logged days and moves between weeks', async () => {
    const h = onboardedDb();
    const a = eat(h, today);
    const prevWeekDay = shiftDate(weekStartOf(today), -3);
    eat(h, prevWeekDay, 'dosa-masala', 2);
    weigh(h, 0, 78);
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/reports/week', wrapper: Wrapper });

    expect(await screen.findByLabelText(`Avg kcal / day: ${a.calories.toLocaleString('en-US')}`)).toBeTruthy();
    expect(screen.getByLabelText(`Days logged: 1/${dayIndexInWeek() + 1}`)).toBeTruthy();
    expect(screen.getByText(/this week \(1 weigh-in\)/)).toBeTruthy();
    layoutCharts();

    fireEvent.press(screen.getByRole('button', { name: 'Previous week' }));
    expect(await screen.findByText(weekLabel(shiftDate(weekStartOf(today), -7)))).toBeTruthy();
    expect(await screen.findByLabelText('Days logged: 1/7')).toBeTruthy();
    expect(screen.getByText('No weigh-ins this week.')).toBeTruthy();
  });

  it('weekly: judges earlier days by the target they had, not by a new one', async () => {
    const h = onboardedDb();
    const goal = h.repositories.profile.getGoal()!;
    const past = shiftDate(weekStartOf(today), -3);
    const kcal = eat(h, past, 'dosa-masala', 4).calories;
    h.db.update(targetHistory).set({ calorieTarget: kcal }).run(); // on target back then
    h.repositories.profile.saveGoal({ ...goal, calorieTarget: kcal * 2 });
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: `/reports/week?start=${past}`, wrapper: Wrapper });
    expect(await screen.findByLabelText('On target: 1')).toBeTruthy();
  });

  it('weekly: reviews a finished week, with a focus only for the latest', async () => {
    const h = onboardedDb();
    const start = shiftDate(weekStartOf(today), -7);
    for (const i of [0, 1]) eat(h, shiftDate(start, i));
    eat(h, shiftDate(start, -7));
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: `/reports/week?start=${start}`, wrapper: Wrapper });
    expect(await screen.findByText('Log food on 4 days')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Previous week' }));
    expect(await screen.findByLabelText('Days logged: 1/7')).toBeTruthy();
    expect(screen.queryByText('Focus for the current week')).toBeNull();
  });

  it('reviews last week on the Progress tab, and nothing when it is empty', async () => {
    const h = onboardedDb();
    eat(h, shiftDate(weekStartOf(today), -3));
    renderRouter(routes, { initialUrl: '/progress', wrapper: createWrapper(h).Wrapper });
    expect(await screen.findByText('Last week')).toBeTruthy();
    expect(screen.getByText('Log food on 3 days')).toBeTruthy();
    screen.unmount();
    renderRouter(routes, { initialUrl: '/progress', wrapper: createWrapper(onboardedDb()).Wrapper });
    expect(await screen.findByText('This week')).toBeTruthy();
    expect(screen.queryByText('Last week')).toBeNull();
  });

  it('points to the review on Today for the first two days of a week', async () => {
    const h = onboardedDb();
    const start = weekStartOf(today);
    eat(h, shiftDate(start, -3));
    const { Wrapper } = createWrapper(h);
    const first = render(<WeekReviewPrompt today={shiftDate(start, 1)} />, { wrapper: Wrapper });
    expect(await screen.findByText('This week: log food on 3 days')).toBeTruthy();
    first.rerender(<WeekReviewPrompt today={shiftDate(start, 2)} />);
    expect(screen.queryByText('Your week in review')).toBeNull();
  });

  it('shares an image or PDF only when asked, with weight only when turned on', async () => {
    resetSharing();
    resetFileSystem();
    const h = onboardedDb();
    const start = shiftDate(weekStartOf(today), -7);
    eat(h, start);
    h.repositories.body.logWeight({ weightKg: 79, measuredAt: eatenAtFor(shiftDate(start, 1)) });
    renderRouter(routes, { initialUrl: `/reports/week?start=${start}`, wrapper: createWrapper(h).Wrapper });
    fireEvent.press(await screen.findByRole('button', { name: 'Share report' }));
    expect(screen.queryByText('Weight trend')).toBeNull();
    expect(shareMock.shared).toEqual([]);

    fireEvent.press(await screen.findByRole('button', { name: 'Share image' }));
    await waitFor(() => expect(shareMock.shared).toEqual([{ uri: `file:///cache/reports/Thrumwell-weekly-report-${start}.png`, mimeType: 'image/png' }]));

    fireEvent(screen.getByLabelText('Include weight trend'), 'valueChange', true);
    expect(await screen.findByText('Weight trend')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Share PDF' }));
    await waitFor(() => expect(shareMock.shared).toHaveLength(2));
    expect(shareMock.html).toContain('Weight trend');
    expect(shareMock.html).not.toContain('Ravi');
    // Only the latest report is kept.
    expect([...fsMock.files.keys()].filter((k) => k.startsWith('file:///cache'))).toEqual([`file:///cache/reports/Thrumwell-weekly-report-${start}.pdf`]);

    shareMock.fail = true;
    await waitFor(() => {
      fireEvent.press(screen.getByRole('button', { name: 'Share image' })); // ignored until the last share is done
      expect(screen.getByText(/Nothing was shared/)).toBeTruthy();
    });
  });

  it('has nothing to share for an empty week', async () => {
    const start = shiftDate(weekStartOf(today), -7);
    renderRouter(routes, { initialUrl: `/reports/week?start=${start}`, wrapper: createWrapper(onboardedDb()).Wrapper });
    expect(await screen.findByText('No food logged this week.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Share report' })).toBeNull();
  });

  it('weekly: says when targets were not recorded yet', async () => {
    const h = onboardedDb();
    const past = shiftDate(weekStartOf(today), -3);
    eat(h, past);
    h.db.update(targetHistory).set({ localDate: today }).run();
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: `/reports/week?start=${past}`, wrapper: Wrapper });
    expect(await screen.findByLabelText('On target: —')).toBeTruthy();
    expect(screen.getByText(/1 earlier logged day isn’t compared/)).toBeTruthy();
  });

  it('weekly: honours a Sunday week start', async () => {
    const h = onboardedDb();
    h.repositories.settings.set('weekStartsOn', 0);
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/reports/week', wrapper: Wrapper });
    expect(await screen.findByText(weekLabel(weekStartOf(today, 0)))).toBeTruthy();
  });

  it('daily: eaten, estimated burn and net', async () => {
    const h = onboardedDb();
    const a = eat(h, today);
    h.repositories.workouts.createCardio({
      startedAt: eatenAtFor(today),
      exerciseId: seedExerciseId('walking'),
      intensity: 'moderate',
      durationMin: 30,
      bodyweightKg: 80,
    });
    const burned = h.repositories.activity.day(today).burnedKcal;
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/reports/day', wrapper: Wrapper });

    expect(await screen.findByLabelText(`Eaten: ${a.calories}`)).toBeTruthy();
    expect(screen.getByLabelText(`Burned (est.): ${burned}`)).toBeTruthy();
    expect(screen.getByLabelText(`Net: ${a.calories - burned}`)).toBeTruthy();
    expect(screen.getByText('1 of 4 meals logged.')).toBeTruthy();
    expect(screen.getByText('Walking')).toBeTruthy();
  });

  it('monthly: records, weight and goal completion', async () => {
    const h = onboardedDb();
    const start = today.slice(0, 8) + '01';
    const bench = (date: string, kg: number) =>
      h.repositories.workouts.createStrength({
        startedAt: eatenAtFor(date),
        bodyweightKg: 80,
        exercises: [{ exerciseId: seedExerciseId('bench_press'), sets: [{ reps: 5, weightKg: kg }] }],
      });
    bench(shiftDate(start, -10), 60);
    const prId = bench(today, 70);
    weigh(h, 0, 77);
    const { Wrapper } = createWrapper(h);
    renderRouter(routes, { initialUrl: '/reports/month', wrapper: Wrapper });

    expect(await screen.findByText('Bench press (barbell)')).toBeTruthy();
    expect(screen.getByLabelText('Personal record: Heaviest')).toBeTruthy();
    expect(screen.getByLabelText(/^Goal \d+% complete$/)).toBeTruthy();
    layoutCharts();
    fireEvent.press(screen.getByText('Bench press (barbell)'));
    expect(await screen.findByText('5 reps × 70 kg')).toBeTruthy();
    expect(prId).toBeTruthy();
  });
});

describe('custom report', () => {
  it('covers the dates chosen', async () => {
    const h = onboardedDb();
    eat(h, today);
    eat(h, shiftDate(today, -40));
    renderRouter(routes, { initialUrl: '/reports/custom', wrapper: createWrapper(h).Wrapper });

    expect(await screen.findByText(/^Logged 1 of 30 days/)).toBeTruthy();
    fireEvent.press(screen.getByText('90 days'));
    expect(await screen.findByText(/^Average per logged day, by week. Logged 2 of \d+ days/)).toBeTruthy();

    // Starting today leaves one day, and no preset chosen.
    fireEvent.press(screen.getByRole('button', { name: periodLabel(shiftDate(today, -89), shiftDate(today, -89)) }));
    fireEvent.press(await screen.findByText('Today'));
    expect(await screen.findByText(/^Logged 1 of 1 days/)).toBeTruthy();
    expect(screen.queryByRole('radio', { checked: true })).toBeNull();
    expect(screen.getByLabelText('Share report')).toBeTruthy();
  });
});
