import { weekStartOf } from '@thrumwell/db';
import { calorieBalance } from '@thrumwell/nutrition-core';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { AppText, DateSelector, ErrorState, LoadingState, OfflineBanner, SectionHeader } from '@/components/ui';
import { MacroGrid } from '@/features/food/components';
import { dateLabel, shiftDate, todayLocal } from '@/features/food/format';
import { useDay } from '@/features/food/queries';
import { useGoal, useProfile } from '@/features/profile/queries';
import { useSettings } from '@/features/settings/use-settings';
import {
  ActivitySummary,
  Avatar,
  CalorieOverview,
  greeting,
  MealsSummary,
  QuickActions,
  WeightSummary,
} from '@/features/today/components';
import { useActivityDay, useActivityRange, useLatestWeight, useWeightTrend } from '@/features/today/queries';

const LONG_DATE: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };

export default function TodayScreen() {
  const today = todayLocal();
  const [date, setDate] = useState(today);
  const isToday = date === today;

  const profile = useProfile();
  const goal = useGoal();
  const day = useDay(date);
  const activity = useActivityDay(date);
  const latest = useLatestWeight();
  const trend = useWeightTrend();
  const settings = useSettings();

  const startsOn = settings.data?.weekStartsOn ?? 1;
  const weekDates = useMemo(() => {
    const start = weekStartOf(today, startsOn);
    return Array.from({ length: 7 }, (_, i) => shiftDate(start, i));
  }, [today, startsOn]);
  const weekActivity = useActivityRange(weekDates);

  const name = profile.data?.name.trim() ?? '';
  const title = `${greeting(new Date().getHours())}${name ? `, ${name}` : ''}`;
  const subtitle = isToday ? new Date().toLocaleDateString('en-GB', LONG_DATE) : dateLabel(date, today);

  const openDiary = () => router.navigate({ pathname: '/food', params: { date } });
  const addFood = () => router.push({ pathname: '/food/add', params: { date } });
  const logWeight = () => router.push('/weight/log');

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

  return (
    <ScreenContainer>
      <ScreenHeader
        subtitle={subtitle}
        title={title}
        right={<Avatar name={name} onPress={() => router.navigate('/profile')} />}
      />
      <OfflineBanner />
      <DateSelector
        label={dateLabel(date, today)}
        onPrevious={() => setDate((d) => shiftDate(d, -1))}
        onNext={() => setDate((d) => shiftDate(d, 1))}
        canGoNext={date < today}
      />

      <QuickActions
        actions={[
          { label: 'Scan food', icon: 'camera-outline', onPress: () => router.push({ pathname: '/analyze', params: { date } }) },
          { label: 'Add food', icon: 'plus-circle-outline', onPress: addFood },
          { label: 'Log workout', icon: 'dumbbell', onPress: () => router.push({ pathname: '/workout/new', params: { date } }) },
          { label: 'Log weight', icon: 'scale-bathroom', onPress: logWeight },
        ]}
      />

      {day.isError || activity.isError ? (
        <ErrorState title="Couldn't load this day" message="Your data is safe on this device. Try again." />
      ) : !ready || !balance ? (
        <LoadingState />
      ) : (
        <>
          <CalorieOverview balance={balance} />

          {goal.data ? (
            <View>
              <SectionHeader title="Nutrition" />
              <MacroGrid totals={day.data!.totals} goal={goal.data} />
            </View>
          ) : null}

          <View>
            <SectionHeader title="Meals" actionLabel="Open diary" onAction={openDiary} />
            <MealsSummary
              day={day.data!}
              onOpen={openDiary}
              onAdd={(meal) => router.push({ pathname: '/food/add', params: { date, meal } })}
            />
          </View>

          <View>
            <SectionHeader title="Activity" actionLabel="History" onAction={() => router.navigate('/activity')} />
            <ActivitySummary activity={activity.data!} weekDays={weekActivity.data} today={today} />
          </View>
        </>
      )}

      <View>
        <SectionHeader title="Weight" />
        {latest.data === undefined || trend.data === undefined || !settings.data ? (
          <LoadingState />
        ) : (
          <WeightSummary latest={latest.data} trend={trend.data} unit={settings.data.weightUnit} onLog={logWeight} />
        )}
      </View>
      {!isToday ? (
        <AppText variant="caption" align="center">
          Weight shows your latest weigh-in, whatever day is selected.
        </AppText>
      ) : null}
    </ScreenContainer>
  );
}
