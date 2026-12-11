import type { FoodRecord, MealTemplate, MealType, ProductRecord } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, EmptyState, IconButton, ListRow, SearchInput, SegmentedControl, Surface } from '@/components/ui';
import { FoodRow } from '@/features/food/components';
import { dateLabel, defaultMealFor, formatKcal, isMealType, MEAL_OPTIONS, todayLocal } from '@/features/food/format';
import { useFavoriteProducts, useRecentProducts } from '@/features/food/product-queries';
import { useCustomFoods, useFavoriteFoods, useFoodSearch, useRecentFoods, useTemplates } from '@/features/food/queries';
import { Space } from '@/theme/tokens';

export default function AddFoodScreen() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const date = params.date ?? todayLocal();
  const [meal, setMeal] = useState<MealType>(isMealType(params.meal) ? params.meal : defaultMealFor(new Date().getHours()));
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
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
        placeholder="Search foods, e.g. idli, dal, banana"
        label="Search foods"
      />
      {searching ? (
        <SearchResults query={deferred} onOpen={openFood} onCreate={createCustom} />
      ) : (
        <Shortcuts onOpenFood={openFood} onOpenTemplate={openTemplate} onOpenProduct={openProduct} />
      )}
      <Button label="Create custom food" icon="plus" variant="secondary" onPress={createCustom} fullWidth />
    </ScreenContainer>
  );
}

function SearchResults({ query, onOpen, onCreate }: { query: string; onOpen: (f: FoodRecord) => void; onCreate: () => void }) {
  const results = useFoodSearch(query);
  if (!results.data) return null;
  if (results.data.length === 0) {
    return (
      <EmptyState
        icon="food-off-outline"
        title={`No foods match “${query.trim()}”`}
        message="Try a shorter or different name, or add it as your own food."
        actionLabel="Create custom food"
        onAction={onCreate}
      />
    );
  }
  return (
    <View style={styles.section}>
      <AppText variant="label">{results.data.length === 1 ? '1 result' : `${results.data.length} results`}</AppText>
      <FoodList foods={results.data} onOpen={onOpen} />
    </View>
  );
}

function Shortcuts({
  onOpenFood,
  onOpenTemplate,
  onOpenProduct,
}: {
  onOpenFood: (f: FoodRecord) => void;
  onOpenTemplate: (t: MealTemplate) => void;
  onOpenProduct: (p: ProductRecord) => void;
}) {
  const templates = useTemplates();
  const favorites = useFavoriteFoods();
  const recent = useRecentFoods();
  const custom = useCustomFoods();
  const favoriteProducts = useFavoriteProducts();
  const recentProducts = useRecentProducts();
  // Favourite products first, then other recent products, without repeats.
  const products = [...(favoriteProducts.data ?? []), ...(recentProducts.data ?? [])].filter(
    (p, i, all) => all.findIndex((q) => q.id === p.id) === i,
  );
  const empty =
    !templates.data?.length && !favorites.data?.length && !recent.data?.length && !custom.data?.length && !products.length;

  if (empty) {
    return (
      <AppText variant="bodySecondary">
        Search the built-in food list (Indian and everyday foods). Foods you log, favorite or save as meals will show up here.
      </AppText>
    );
  }
  return (
    <>
      {templates.data?.length ? (
        <View style={styles.section}>
          <AppText variant="label">Saved meals</AppText>
          <Surface padded={false}>
            {templates.data.map((t, i) => (
              <ListRow
                key={t.id}
                title={t.name}
                subtitle={`${t.items.length} ${t.items.length === 1 ? 'item' : 'items'} · ${formatKcal(t.items.reduce((s, it) => s + it.calories, 0))}`}
                icon={t.isFavorite ? 'star' : 'silverware-fork-knife'}
                iconColor={t.isFavorite ? 'warning' : 'textSecondary'}
                onPress={() => onOpenTemplate(t)}
                last={i === templates.data.length - 1}
              />
            ))}
          </Surface>
        </View>
      ) : null}
      {favorites.data?.length ? (
        <View style={styles.section}>
          <AppText variant="label">Favorites</AppText>
          <FoodList foods={favorites.data} onOpen={onOpenFood} />
        </View>
      ) : null}
      {recent.data?.length ? (
        <View style={styles.section}>
          <AppText variant="label">Recent</AppText>
          <FoodList foods={recent.data} onOpen={onOpenFood} />
        </View>
      ) : null}
      {products.length ? (
        <View style={styles.section}>
          <AppText variant="label">Products</AppText>
          <Surface padded={false}>
            {products.map((p, i) => (
              <ListRow
                key={p.id}
                title={p.name}
                subtitle={`${p.brand ? `${p.brand} · ` : ''}${Math.round(p.kcalPer100g)} kcal per 100 g`}
                icon={favoriteProducts.data?.some((f) => f.id === p.id) ? 'star' : 'barcode'}
                iconColor={favoriteProducts.data?.some((f) => f.id === p.id) ? 'warning' : 'textSecondary'}
                onPress={() => onOpenProduct(p)}
                last={i === products.length - 1}
              />
            ))}
          </Surface>
        </View>
      ) : null}
      {custom.data?.length ? (
        <View style={styles.section}>
          <AppText variant="label">My foods</AppText>
          <FoodList foods={custom.data} onOpen={onOpenFood} />
        </View>
      ) : null}
    </>
  );
}

function FoodList({ foods, onOpen }: { foods: FoodRecord[]; onOpen: (f: FoodRecord) => void }) {
  return (
    <Surface padded={false}>
      {foods.map((f, i) => (
        <FoodRow key={f.id} food={f} onPress={() => onOpen(f)} last={i === foods.length - 1} />
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  section: { gap: Space.sm },
  headerActions: { flexDirection: 'row' },
});
