import { itemFromFood, type FoodRecord, type MealType } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, EmptyState, ErrorToast, IconButton, LoadingState, SegmentedControl } from '@/components/ui';
import { loggedToast } from '@/features/food/logged-toast';
import { NutritionSummary, VerificationBadge } from '@/features/food/components';
import {
  dateLabel, diaryOn,
  defaultMealFor,
  formatGrams,
  isMealType,
  MEAL_LABELS,
  MEAL_OPTIONS,
  todayLocal,
} from '@/features/food/format';
import { defaultPortion, PortionFields, unitsFor, usePortion } from '@/features/food/portion';
import { useFood, useIsFavorite, useLogFood, useSetFavorite } from '@/features/food/queries';
import { useFoodUnit } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

export default function FoodDetailScreen() {
  const { foodId, meal, date } = useLocalSearchParams<{ foodId: string; meal?: string; date?: string }>();
  const food = useFood(foodId);

  if (food.isPending)
    return (
      <Shell title="Food">
        <LoadingState />
      </Shell>
    );
  if (!food.data) {
    return (
      <Shell title="Food">
        <EmptyState icon="food-off-outline" title="Food not found" message="It may have been removed." />
      </Shell>
    );
  }
  return (
    <FoodDetail
      food={food.data}
      initialMeal={isMealType(meal) ? meal : defaultMealFor(new Date().getHours())}
      date={date ?? todayLocal()}
    />
  );
}

function Shell({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <ScreenContainer>
      <StackHeader title={title} right={right} />
      {children}
    </ScreenContainer>
  );
}

function FoodDetail({ food, initialMeal, date }: { food: FoodRecord; initialMeal: MealType; date: string }) {
  const weight = useFoodUnit();
  const portion = usePortion(defaultPortion(food, weight), food.servingGrams);
  const [meal, setMeal] = useState(initialMeal);
  const favorite = useIsFavorite(food.id);
  const setFavorite = useSetFavorite();
  const log = useLogFood();

  const preview = itemFromFood(food, portion.quantity ?? 0, portion.unit);
  const isFav = favorite.data === true;

  const add = () => {
    if (portion.quantity == null) return;
    log.mutate(
      { food, quantity: portion.quantity, unit: portion.unit, mealType: meal, localDate: date },
      {
        onSuccess: () => {
          loggedToast(meal, date);
          router.dismissTo(diaryOn(date));
        },
      },
    );
  };

  return (
    <Shell
      title={food.name}
      right={
        <View style={styles.actions}>
          {food.isCustom ? (
            <IconButton
              icon="pencil-outline"
              label="Edit food"
              onPress={() => router.push({ pathname: '/food/custom', params: { id: food.id } })}
            />
          ) : null}
          <IconButton
            icon={isFav ? 'star' : 'star-outline'}
            color={isFav ? 'gold' : 'text'}
            label={isFav ? 'Remove from favorites' : 'Add to favorites'}
            onPress={() => setFavorite.mutate({ id: food.id, favorite: !isFav })}
          />
        </View>
      }>
      <View style={styles.meta}>
        <VerificationBadge verification={food.verification} />
        <AppText variant="caption">
          {food.verification === 'estimated'
            ? 'Typical values, rounded. Home recipes vary.'
            : food.verification === 'user'
              ? 'Entered by you.'
              : 'From a verified source.'}
        </AppText>
      </View>
      <PortionFields portion={portion} units={unitsFor(food, weight)} />
      <NutritionSummary macros={preview} grams={preview.grams} />
      <AppText variant="caption">
        Per 100 g: {Math.round(food.kcalPer100g)} kcal · P {food.proteinPer100g} g · C {food.carbsPer100g} g · F {food.fatPer100g}{' '}
        g{food.servingUnit !== 'g' ? ` · 1 ${food.servingUnit} ≈ ${formatGrams(food.servingGrams, weight)}` : ''}
      </AppText>
      <View style={styles.section}>
        <AppText variant="label">Meal · {dateLabel(date)}</AppText>
        <SegmentedControl value={meal} options={MEAL_OPTIONS} onChange={setMeal} accessibilityLabel="Meal" />
      </View>
      {log.isError ? <ErrorToast title="Couldn't add this food" message="Nothing was saved. Try again." /> : null}
      <Button
        label={`Add to ${MEAL_LABELS[meal].toLowerCase()}`}
        onPress={add}
        disabled={portion.quantity == null}
        loading={log.isPending}
        fullWidth
      />
    </Shell>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row' },
  meta: { gap: Space.xs },
  section: { gap: Space.sm },
});
