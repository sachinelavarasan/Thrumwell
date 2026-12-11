import type { MealType } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { AppText, DateSelector, ErrorState, IconButton, LoadingState } from '@/components/ui';
import { DayTotals, MealCalorieTimeline, MealSection } from '@/features/food/components';
import { dateLabel, MEAL_LABELS, shiftDate, todayLocal } from '@/features/food/format';
import { useCopyMeal, useDay } from '@/features/food/queries';
import { useGoal } from '@/features/profile/queries';
import { Space } from '@/theme/tokens';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (d: string | undefined, today: string) => (d && DATE_RE.test(d) && d <= today ? d : null);

export default function FoodScreen() {
  const today = todayLocal();
  const params = useLocalSearchParams<{ date?: string }>();
  const [date, setDate] = useState(validDate(params.date, today) ?? today);
  // Other screens (Today) open the diary on a given day: follow a new param.
  const [seenParam, setSeenParam] = useState(params.date);
  if (params.date !== seenParam) {
    setSeenParam(params.date);
    const requested = validDate(params.date, today);
    if (requested) setDate(requested);
  }
  const day = useDay(date);
  const goal = useGoal();
  const copy = useCopyMeal();
  const [notice, setNotice] = useState<string | null>(null);

  const go = (days: number) => {
    setNotice(null);
    setDate((d) => shiftDate(d, days));
  };

  const addTo = (mealType: MealType) => router.push({ pathname: '/food/add', params: { meal: mealType, date } });

  const copyToToday = (mealType: MealType) =>
    copy.mutate(
      { from: { localDate: date, mealType }, to: { localDate: today, mealType } },
      { onSuccess: () => setNotice(`${MEAL_LABELS[mealType]} copied to today.`) },
    );

  return (
    <ScreenContainer>
      <ScreenHeader
        title="Food"
        right={
          <IconButton
            icon="magnify"
            label="Search foods"
            filled
            onPress={() => router.push({ pathname: '/food/add', params: { date } })}
          />
        }
      />
      <DateSelector label={dateLabel(date, today)} onPrevious={() => go(-1)} onNext={() => go(1)} canGoNext={date < today} />
      {day.isError ? (
        <ErrorState title="Couldn't load your diary" message="Your entries are safe on this device. Try again." />
      ) : !day.data ? (
        <LoadingState />
      ) : (
        <>
          <DayTotals totals={day.data.totals} goal={goal.data} />
          <MealCalorieTimeline meals={day.data.meals} />
          {notice ? (
            <AppText variant="bodySecondary" color="positive" accessibilityLiveRegion="polite">
              {notice}
            </AppText>
          ) : null}
          <View style={styles.meals}>
            {day.data.meals.map((meal) => (
              <MealSection
                key={meal.mealType}
                meal={meal}
                onAdd={() => addTo(meal.mealType)}
                onPressItem={(item) => router.push({ pathname: '/food/item/[itemId]', params: { itemId: item.id } })}
                onCopyToToday={date < today ? () => copyToToday(meal.mealType) : undefined}
                onSaveAsMeal={() => router.push({ pathname: '/food/save-meal', params: { meal: meal.mealType, date } })}
              />
            ))}
          </View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  meals: { gap: Space.xxxl },
});
