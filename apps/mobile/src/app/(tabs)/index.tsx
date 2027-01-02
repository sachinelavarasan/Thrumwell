import { calorieBalance } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/layout/screen';
import {
  AppText,
  BentoGrid,
  ErrorState,
  IconButton,
  LoadingState,
  LogoTile,
  OfflineBanner,
  Reveal,
  SectionHeader,
} from '@/components/ui';
import { DayPicker } from '@/features/calendar/day-picker';
import { LogTiles, MacroBars } from '@/features/food/components';
import { diaryOn, todayLocal } from '@/features/food/format';
import { useDay, useLoggingStreak, useTemplates } from '@/features/food/queries';
import { useDayGoal } from '@/features/goals/day-targets';
import { useProfile } from '@/features/profile/queries';
import { WeekReviewPrompt } from '@/features/progress/week-review';
import { useSettings } from '@/features/settings/use-settings';
import {
  CalorieHero,
  MealsSummary,
  StepsTile,
  StreakChip,
  UpNext,
  WaterTile,
  WeightTile,
  WorkoutList,
  WorkoutTile,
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
import { GLASS_ML } from '@/features/today/water';
import { useWorkoutsOnDate } from '@/features/workouts/queries';
import { canSpeak } from '@/services/speech';
import { FontFamily, Space } from '@/theme/tokens';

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

  const name = profile.data?.name.trim() ?? '';
  const hello = name ? `Hello, ${name}` : 'Hello';

  const openDiary = () => router.navigate(diaryOn(date));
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
    <View>
      <SectionHeader title="Quick log" />
      <LogTiles
        actions={[
          {
            label: canSpeak ? 'Snap' : 'Snap meal',
            spoken: 'Snap meal',
            icon: 'camera-outline',
            onPress: () => router.push({ pathname: '/analyze', params: mealParams }),
          },
          ...(canSpeak
            ? [
                {
                  label: 'Speak',
                  spoken: 'Add food by voice',
                  icon: 'microphone-outline' as const,
                  onPress: () => router.push({ pathname: '/food/add', params: { ...mealParams, voice: '1' } }),
                },
              ]
            : []),
          {
            label: 'Barcode',
            icon: 'barcode-scan',
            onPress: () => router.push({ pathname: '/analyze/barcode', params: mealParams }),
          },
          { label: 'Search', icon: 'magnify', onPress: () => router.push({ pathname: '/food/add', params: mealParams }) },
          { label: 'Weigh in', icon: 'scale-bathroom', onPress: logWeight },
        ]}
      />
    </View>
  );

  // Not tied to the day on screen, so it is still there when that day can't be read.
  const weightTile =
    latest.data === undefined || trend.data === undefined || !settings.data ? (
      <LoadingState />
    ) : (
      <WeightTile
        latest={latest.data}
        trend={trend.data}
        series={series.data ?? []}
        unit={settings.data.weightUnit}
        isToday={isToday}
        onLog={logWeight}
      />
    );
  const dayWorkouts = workouts.data ?? [];

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <LogoTile />
          <AppText variant="h2" style={styles.wordmark}>
            thrumwell
          </AppText>
          <IconButton icon="bell-outline" label="Reminders" outlined onPress={() => router.push('/settings/reminders')} />
        </View>
        <AppText variant="title" accessibilityRole="header" accessibilityLabel={hello} numberOfLines={2}>
          {hello}
          <AppText variant="title" color="activity">
            .
          </AppText>
        </AppText>
        <DayPicker
          date={date}
          today={today}
          onChange={setDate}
          trailing={streak.data ? <StreakChip streak={streak.data} /> : null}
        />
      </View>
      <OfflineBanner />

      {day.isError || activity.isError ? (
        <>
          <ErrorState title="Couldn't load this day" message="Your data is safe on this device. Try again." />
          {quickActions}
          {weightTile}
        </>
      ) : !ready || !balance ? (
        <LoadingState />
      ) : (
        <>
          <Reveal index={0}>
            <CalorieHero balance={balance} dayKind={goal.kind} unknownTarget={goal.unknown} />
          </Reveal>

          {goal.data ? (
            <Reveal index={1}>
              <SectionHeader title="Macros" />
              <MacroBars totals={day.data!.totals} goal={goal.data} />
            </Reveal>
          ) : null}

          <Reveal index={1}>{quickActions}</Reveal>

          {isToday ? <WeekReviewPrompt today={today} /> : null}

          {nextMeal && suggestions.length > 0 ? (
            <Reveal index={2}>
              <UpNext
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
            <SectionHeader title={isToday ? "Today's meals" : 'Meals'} actionLabel="Open diary" onAction={openDiary} />
            <MealsSummary
              day={day.data!}
              onOpen={openDiary}
              onAdd={(meal) => router.push({ pathname: '/food/add', params: { date, meal } })}
            />
          </Reveal>

          <Reveal index={4}>
            <SectionHeader title={isToday ? 'Daily essentials' : 'That day'} />
            <BentoGrid>
              {water.data !== undefined && settings.data ? (
                <WaterTile
                  totalMl={water.data}
                  goalMl={settings.data.dailyWaterGoalMl}
                  onAdd={() => addWater.mutate({ localDate: date, amountMl: GLASS_ML })}
                  onRemove={() => removeWater.mutate(date)}
                  onSetGoal={() => router.push('/settings/daily-goals')}
                />
              ) : null}
              {settings.data ? (
                <StepsTile
                  steps={activity.data!.steps}
                  goal={settings.data.dailyStepsGoal}
                  onPress={() => router.navigate('/activity')}
                />
              ) : null}
              {weightTile}
              {workouts.data && dayWorkouts.length < 2 ? (
                <WorkoutTile
                  workout={dayWorkouts[0] ?? null}
                  activeKcal={activity.data!.activeKcal}
                  onOpen={openWorkout}
                  onLog={() => router.push({ pathname: '/workout/new', params: { date } })}
                />
              ) : null}
            </BentoGrid>
          </Reveal>

          {dayWorkouts.length > 1 ? (
            <Reveal index={5}>
              <SectionHeader
                title={isToday ? "Today's workouts" : 'Workouts'}
                actionLabel="Activity"
                onAction={() => router.navigate('/activity')}
              />
              <WorkoutList workouts={dayWorkouts} onOpen={openWorkout} />
            </Reveal>
          ) : null}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: Space.md, paddingTop: Space.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  wordmark: { flex: 1, fontFamily: FontFamily.bold },
});
