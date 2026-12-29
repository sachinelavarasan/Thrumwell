import { calorieBalance } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { AppText, ErrorState, LoadingState, OfflineBanner, Reveal, SectionHeader } from '@/components/ui';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { useDay, useDiaryWeek, useLoggingStreak, useTemplates } from '@/features/food/queries';
import { useDayGoal } from '@/features/goals/day-targets';
import { useProfile } from '@/features/profile/queries';
import { useSettings } from '@/features/settings/use-settings';
import {
  Avatar,
  CalorieCard,
  greeting,
  MealsSummary,
  QuickActions,
  StepsTile,
  StreakChip,
  TileRow,
  TodayWorkouts,
  UpNextCard,
  WaterTile,
  WeekStrip,
  WeightTile,
} from '@/features/today/components';
import {
  useActivityDay,
  useAddWater,
  useLatestWeight,
  useRemoveLastWater,
  useWaterDay,
  useWeightSeries,
  useWeightTrend,
} from '@/features/today/queries';
import { nextMealToLog, suggestMeals } from '@/features/today/suggestions';
import { stripDates } from '@/features/today/week-strip';
import { GLASS_ML } from '@/features/today/water';
import { useWorkoutsOnDate } from '@/features/workouts/queries';
import { Space } from '@/theme/tokens';

const LONG_DATE: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };

export default function TodayScreen() {
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const isToday = date === today;

  const profile = useProfile();
  const goal = useDayGoal(date);
  const day = useDay(date);
  const activity = useActivityDay(date);
  const workouts = useWorkoutsOnDate(date);
  const latest = useLatestWeight();
  const trend = useWeightTrend();
  const series = useWeightSeries();
  const settings = useSettings();
  const templates = useTemplates();
  const streak = useLoggingStreak(today);
  const water = useWaterDay(date);
  const addWater = useAddWater();
  const removeWater = useRemoveLastWater();

  // The last seven days; an older day brings up the seven-day stretch that holds it.
  const weekDates = useMemo(() => stripDates(date, today), [date, today]);
  const diaryWeek = useDiaryWeek(weekDates[0]!, weekDates[6]!);
  const logged = useMemo(
    () => new Set((diaryWeek.data ?? []).filter((d) => d.calories > 0).map((d) => d.localDate)),
    [diaryWeek.data],
  );

  const name = profile.data?.name.trim() ?? '';
  const title = `${greeting(new Date().getHours())}${name ? `, ${name}` : ''}`;
  const subtitle = isToday ? new Date().toLocaleDateString('en-GB', LONG_DATE) : dateLabel(date, today);

  const openDiary = () => router.navigate({ pathname: '/food', params: { date } });
  const logWeight = () => router.push('/weight/log');
  const openWorkout = (id: string) => router.push({ pathname: '/workout/[workoutId]', params: { workoutId: id } });

  const ready = day.data && activity.data && goal.data !== undefined;
  const balance =
    day.data && activity.data
      ? calorieBalance({
          target: goal.data?.calorieTarget ?? 0,
          eaten: day.data.totals.calories,
          burned: activity.data.burnedKcal,
          tdeeKcal: goal.data?.tdeeKcal,
        })
      : null;

  // Suggestions are about what to eat next, so only for today and only with a calorie target.
  const nextMeal = isToday && day.data ? nextMealToLog(day.data.meals, new Date().getHours()) : null;
  const suggestions =
    nextMeal && balance && balance.target > 0
      ? suggestMeals(templates.data ?? [], {
          mealType: nextMeal,
          kcalLeft: balance.remaining,
          proteinLeftG: (goal.data?.proteinTargetG ?? 0) - day.data!.totals.proteinG,
        })
      : [];

  const mealParams = { date, ...(nextMeal ? { meal: nextMeal } : {}) };
  const quickActions = (
    <QuickActions
      actions={[
        { label: 'Snap meal', icon: 'camera-outline', onPress: () => router.push({ pathname: '/analyze', params: mealParams }) },
        { label: 'Barcode', icon: 'barcode-scan', onPress: () => router.push({ pathname: '/analyze/barcode', params: mealParams }) },
        { label: 'Search', icon: 'magnify', onPress: () => router.push({ pathname: '/food/add', params: { date } }) },
        { label: 'Weigh in', icon: 'scale-bathroom', onPress: logWeight },
      ]}
    />
  );

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <ScreenHeader
          subtitle={subtitle}
          title={title}
          right={<Avatar name={name} onPress={() => router.navigate('/profile')} />}
        />
        {streak.data ? <StreakChip streak={streak.data} /> : null}
      </View>
      <OfflineBanner />
      <WeekStrip
        dates={weekDates}
        selected={date}
        today={today}
        logged={logged}
        onSelect={setDate}
        onPrevious={() => setDate((d) => shiftDate(d, -1))}
        onNext={() => setDate((d) => (d < today ? shiftDate(d, 1) : d))}
      />

      {day.isError || activity.isError ? (
        <>
          <ErrorState title="Couldn't load this day" message="Your data is safe on this device. Try again." />
          {quickActions}
        </>
      ) : !ready || !balance ? (
        <LoadingState />
      ) : (
        <>
          <Reveal index={0}>
            <CalorieCard balance={balance} dayKind={goal.kind} totals={day.data!.totals} goal={goal.data ?? null} />
          </Reveal>

          <Reveal index={1}>{quickActions}</Reveal>

          {nextMeal && suggestions.length > 0 ? (
            <Reveal index={2}>
              <UpNextCard
                mealType={nextMeal}
                suggestions={suggestions}
                onOpen={(templateId) =>
                  router.push({ pathname: '/food/template/[templateId]', params: { templateId, meal: nextMeal, date } })
                }
                onSeeAll={() => router.push({ pathname: '/food/add', params: { meal: nextMeal, date } })}
              />
            </Reveal>
          ) : null}

          <Reveal index={3}>
            <SectionHeader title="Meals" actionLabel="Open diary" onAction={openDiary} />
            <MealsSummary
              day={day.data!}
              onOpen={openDiary}
              onAdd={(meal) => router.push({ pathname: '/food/add', params: { date, meal } })}
            />
          </Reveal>

          {water.data !== undefined && settings.data ? (
            <Reveal index={4}>
              <TileRow>
                <WaterTile
                  totalMl={water.data}
                  goalMl={settings.data.dailyWaterGoalMl}
                  onAdd={() => addWater.mutate({ localDate: date, amountMl: GLASS_ML })}
                  onRemove={() => removeWater.mutate(date)}
                  onSetGoal={() => router.push('/settings/goals')}
                />
                <StepsTile
                  steps={activity.data!.steps}
                  goal={settings.data.dailyStepsGoal}
                  onPress={() => router.navigate('/activity')}
                />
              </TileRow>
            </Reveal>
          ) : null}

          <Reveal index={5}>
            <SectionHeader
              title={isToday ? "Today's workouts" : 'Workouts'}
              actionLabel="Activity"
              onAction={() => router.navigate('/activity')}
            />
            {workouts.data ? (
              <TodayWorkouts workouts={workouts.data} activeKcal={activity.data!.activeKcal} onOpen={openWorkout} />
            ) : (
              <LoadingState />
            )}
          </Reveal>
        </>
      )}

      <Reveal index={6}>
        <SectionHeader title="Weight trend" />
        {latest.data === undefined || trend.data === undefined || !settings.data ? (
          <LoadingState />
        ) : (
          <WeightTile
            latest={latest.data}
            trend={trend.data}
            series={series.data ?? []}
            unit={settings.data.weightUnit}
            onLog={logWeight}
          />
        )}
      </Reveal>
      {!isToday ? (
        <AppText variant="caption" align="center">
          Weight shows your latest weigh-in, whatever day is selected.
        </AppText>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: Space.sm },
});
