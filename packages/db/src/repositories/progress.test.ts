import { suggestPlan } from '@thrumwell/nutrition-core';
import { describe, expect, it } from 'vitest';
import { seedDatabase, seedExerciseId, seedFoodId } from '../seed/seed.js';
import { openMigratedDb } from '../test/memory-db.js';
import { itemFromFood } from './diary.js';
import { createRepositories } from './index.js';
import { datesBetween } from './reports.js';

const profile = { name: 'Asha', sex: 'female' as const, birthYear: 1994, heightCm: 162, activityLevel: 'light' as const };
const at = (day: number, hour = 8) => new Date(2026, 11, day, hour).getTime();

function setup() {
  const { db } = openMigratedDb();
  seedDatabase(db);
  const repos = createRepositories(db);
  const plan = suggestPlan({ ...profile, weightKg: 70, goalType: 'cut' });
  repos.profile.completeOnboarding({
    profile,
    goal: { goalType: 'cut', startWeightKg: 70, targetWeightKg: 62, ...plan, targetsSource: 'suggested' },
    weightKg: 70,
    now: new Date(at(1)),
  });
  return repos;
}

describe('weigh-ins', () => {
  it('edits a weigh-in, moving its date, and re-suggests targets when it is the newest', () => {
    const { body, profile: p } = setup();
    const { id } = body.logWeight({ weightKg: 69, measuredAt: at(5) });
    const before = p.getGoal()!.calorieTarget;
    expect(body.updateWeight(id, { weightKg: 66.04, measuredAt: at(6) }).retargeted).toBe(true);
    expect(body.get(id)).toMatchObject({ weightKg: 66, localDate: '2026-12-06' });
    expect(p.getGoal()!.calorieTarget).toBeLessThan(before);
    expect(body.between('2026-12-02', '2026-12-06').map((e) => e.weightKg)).toEqual([66]);
    expect(() => body.updateWeight(id, { weightKg: 5, measuredAt: at(6) })).toThrow(RangeError);
  });

  it('editing an older weigh-in leaves targets alone', () => {
    const { body } = setup();
    const old = body.logWeight({ weightKg: 69, measuredAt: at(3) });
    body.logWeight({ weightKg: 68, measuredAt: at(5) });
    expect(body.updateWeight(old.id, { weightKg: 69.5, measuredAt: at(3) }).retargeted).toBe(false);
  });
});

describe('measurements', () => {
  it('saves, edits, lists and deletes', () => {
    const { body } = setup();
    const id = body.saveMeasurement({ waistCm: 80.04, hipCm: 98, measuredAt: at(2), note: '  morning ' });
    expect(body.latestMeasurement()).toMatchObject({ id, waistCm: 80, hipCm: 98, chestCm: null, localDate: '2026-12-02', note: 'morning' });
    body.saveMeasurement({ waistCm: 79, measuredAt: at(2) }, id);
    expect(body.getMeasurement(id)).toMatchObject({ waistCm: 79, hipCm: null });
    body.saveMeasurement({ armCm: 30, measuredAt: at(9) });
    expect(body.measurements().map((m) => m.localDate)).toEqual(['2026-12-09', '2026-12-02']);
    body.deleteMeasurement(id);
    expect(body.measurements()).toHaveLength(1);
  });

  it('validates', () => {
    const { body } = setup();
    expect(() => body.saveMeasurement({})).toThrow(/at least one/);
    expect(() => body.saveMeasurement({ waistCm: 5 })).toThrow(/waistCm/);
  });
});

describe('milestones', () => {
  it('counts workouts and finds the longest run, ignoring walks and rides', () => {
    const { reports, workouts } = setup();
    expect(reports.milestones()).toEqual({ workouts: 0, longestRunKm: null });
    const cardio = (d: number, slug: string, distanceKm: number | null) =>
      workouts.createCardio({ startedAt: at(d), exerciseId: seedExerciseId(slug), intensity: 'moderate', durationMin: 30, distanceKm, bodyweightKg: 70 });
    cardio(1, 'running', null);
    expect(reports.milestones()).toEqual({ workouts: 1, longestRunKm: null });
    cardio(2, 'running', 5.24);
    cardio(3, 'running', 3);
    cardio(4, 'cycling', 20);
    cardio(5, 'walking', 8);
    expect(reports.milestones()).toEqual({ workouts: 5, longestRunKm: 5.2 });
  });
});

describe('report rows', () => {
  it('lists every date, crossing months', () => {
    expect(datesBetween('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
    expect(datesBetween('2026-12-02', '2026-12-01')).toEqual([]);
  });

  it('aggregates food and workouts per day with zeros for empty days', () => {
    const { reports, diary, foods, workouts } = setup();
    const idli = itemFromFood(foods.get(seedFoodId('idli'))!, 3, 'piece');
    const dosa = itemFromFood(foods.get(seedFoodId('dosa-masala'))!, 1, 'piece');
    diary.addEntry({ localDate: '2026-12-02', eatenAt: at(2), mealType: 'breakfast', source: 'manual', items: [idli] });
    diary.addEntry({ localDate: '2026-12-02', eatenAt: at(2, 9), mealType: 'breakfast', source: 'manual', items: [dosa] });
    diary.addEntry({ localDate: '2026-12-02', eatenAt: at(2, 13), mealType: 'lunch', source: 'manual', items: [idli] });
    workouts.createCardio({ startedAt: at(3), exerciseId: seedExerciseId('walking'), intensity: 'moderate', durationMin: 30, bodyweightKg: 70 });

    const rows = reports.days('2026-12-01', '2026-12-03');
    expect(rows.map((r) => r.localDate)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(rows[0]).toMatchObject({ calories: 0, meals: 0, workouts: 0 });
    expect(rows[1]).toMatchObject({
      calories: idli.calories * 2 + dosa.calories,
      meals: 2,
      workouts: 0,
    });
    expect(rows[1]!.proteinG).toBeCloseTo(idli.proteinG * 2 + dosa.proteinG, 1);
    expect(rows[2]).toMatchObject({ calories: 0, workouts: 1, workoutMinutes: 30 });
    expect(rows[2]!.burnedKcal).toBeGreaterThan(0);
  });
});
