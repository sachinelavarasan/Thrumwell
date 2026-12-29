import type { MealType } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, ScreenHeader } from '@/components/layout/screen';
import { AppText, ErrorState, IconButton, LoadingState, Reveal } from '@/components/ui';
import { DayTotals, MealCard, ScanCard, WeekStrip } from '@/features/food/diary';
import { dateLabel, MEAL_LABELS, shiftDate, todayLocal } from '@/features/food/format';
import { useCopyMeal, useDay, useDiaryWeek } from '@/features/food/queries';
import { goalForDate, useDayGoal } from '@/features/goals/day-targets';
import { useGoal } from '@/features/profile/queries';
import { useSettings } from '@/features/settings/use-settings';
import { nextMealToLog } from '@/features/today/suggestions';
import { stripDates } from '@/features/today/week-strip';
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
  const goal = useDayGoal(date);
  const copy = useCopyMeal();
  const [notice, setNotice] = useState<string | null>(null);

  const settings = useSettings().data;
  // The same seven days as Today's strip.
  const dates = stripDates(date, today);
  const week = useDiaryWeek(dates[0]!, dates[6]!);
  const baseGoal = useGoal().data;
  const weekDays = (week.data ?? []).map((d) => ({
    ...d,
    target: baseGoal ? goalForDate(baseGoal, settings, d.localDate).goal.calorieTarget : 0,
  }));
  const nextMeal = date === today && day.data ? nextMealToLog(day.data.meals, new Date().getHours()) : null;

  const open = (next: string) => {
    setNotice(null);
    setDate(next);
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
        subtitle={dateLabel(date, today)}
        title="Food"
        right={
          <View style={styles.actions}>
            <IconButton
              icon="plus"
              label="Create a custom food"
              color="accent"
              filled
              onPress={() => router.push({ pathname: '/food/custom', params: { date } })}
            />
            <IconButton
              icon="magnify"
              label="Search foods"
              color="accent"
              filled
              onPress={() => router.push({ pathname: '/food/add', params: { date } })}
            />
          </View>
        }
      />
      {weekDays.length > 0 ? (
        <Reveal>
          <WeekStrip
            days={weekDays}
            selected={date}
            today={today}
            onSelect={open}
            onPrevious={() => open(shiftDate(date, -1))}
            onNext={() => open(shiftDate(date, 1))}
          />
        </Reveal>
      ) : (
        <View style={styles.weekPlaceholder} />
      )}
      {day.isError ? (
        <ErrorState title="Couldn't load your diary" message="Your entries are safe on this device. Try again." />
      ) : !day.data ? (
        <LoadingState />
      ) : (
        <>
          <Reveal index={1}>
            <DayTotals totals={day.data.totals} meals={day.data.meals} goal={goal.data} dayKind={goal.kind} />
          </Reveal>
          <Reveal index={2}>
            <ScanCard
              mealType={nextMeal}
              onPress={() => router.push({ pathname: '/analyze', params: { date, ...(nextMeal ? { meal: nextMeal } : {}) } })}
            />
          </Reveal>
          {notice ? (
            <AppText variant="bodySecondary" color="positive" accessibilityLiveRegion="polite">
              {notice}
            </AppText>
          ) : null}
          <Reveal index={3}>
            <View style={styles.meals}>
              {day.data.meals.map((meal) => (
                <MealCard
                  key={meal.mealType}
                  meal={meal}
                  onAdd={() => addTo(meal.mealType)}
                  onPressItem={(item) => router.push({ pathname: '/food/item/[itemId]', params: { itemId: item.id } })}
                  onCopyToToday={date < today ? () => copyToToday(meal.mealType) : undefined}
                  onSaveAsMeal={() => router.push({ pathname: '/food/save-meal', params: { meal: meal.mealType, date } })}
                />
              ))}
            </View>
          </Reveal>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  meals: { gap: Space.md },
  actions: { flexDirection: 'row', gap: Space.xs },
  weekPlaceholder: { height: 64 },
});
