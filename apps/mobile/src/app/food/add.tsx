import type { FoodRecord, MealTemplate, MealType, ProductRecord } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { Button, IconButton, SearchInput, SectionHeader, SegmentedControl } from '@/components/ui';
import { dateLabel, defaultMealFor, isMealType, MEAL_OPTIONS, todayLocal } from '@/features/food/format';
import { MyFoods, SavedMeals, SearchResults } from '@/features/food/library';
import { useTemplates } from '@/features/food/queries';

export default function AddFoodScreen() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const date = params.date ?? todayLocal();
  const [meal, setMeal] = useState<MealType>(isMealType(params.meal) ? params.meal : defaultMealFor(new Date().getHours()));
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const templates = useTemplates().data;
  const searching = deferred.trim().length > 0;

  const openFood = (food: FoodRecord) => router.push({ pathname: '/food/[foodId]', params: { foodId: food.id, meal, date } });
  const openTemplate = (t: MealTemplate) =>
    router.push({ pathname: '/food/template/[templateId]', params: { templateId: t.id, meal, date } });
  const openProduct = (p: ProductRecord) =>
    router.push({ pathname: '/food/product/[productId]', params: { productId: p.id, meal, date } });
  const createCustom = () => router.push({ pathname: '/food/custom', params: { meal, date, name: query.trim() } });

  return (
    <ScreenContainer>
      <StackHeader
        title={`Add food · ${dateLabel(date)}`}
        right={
          <View style={styles.headerActions}>
            <IconButton
              icon="camera-outline"
              label="Analyze a photo"
              onPress={() => router.push({ pathname: '/analyze', params: { meal, date } })}
            />
            <IconButton
              icon="barcode-scan"
              label="Scan a barcode"
              onPress={() => router.push({ pathname: '/analyze/barcode', params: { meal, date } })}
            />
          </View>
        }
      />
      <SegmentedControl value={meal} options={MEAL_OPTIONS} onChange={setMeal} accessibilityLabel="Meal" />
      <SearchInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search foods"
        label="Search foods"
      />
      {searching ? (
        <SearchResults query={deferred} onOpen={openFood} onCreate={createCustom} />
      ) : (
        <>
          {templates?.length ? (
            <View>
              <SectionHeader title="Saved meals" />
              <SavedMeals meals={templates} onOpen={openTemplate} />
            </View>
          ) : null}
          <MyFoods onOpenFood={openFood} onOpenProduct={openProduct} hasMeals={!!templates?.length} />
        </>
      )}
      <Button label="Create custom food" icon="plus" variant="secondary" onPress={createCustom} fullWidth />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row' },
});
