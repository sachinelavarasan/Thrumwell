import { itemFromProduct, PRODUCT_SERVING_UNIT, productVerification, type MealType, type ProductRecord } from '@thrumwell/db';
import { Image } from 'expo-image';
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
import { defaultPortion, PortionFields, usePortion } from '@/features/food/portion';
import { useIsProductFavorite, useLogProduct, useProduct, useSetProductFavorite } from '@/features/food/product-queries';
import { useFoodUnit } from '@/features/settings/use-settings';
import { Radius, Space } from '@/theme/tokens';

export default function ProductScreen() {
  const { productId, meal, date } = useLocalSearchParams<{ productId: string; meal?: string; date?: string }>();
  const product = useProduct(productId);
  if (!product.data) {
    return (
      <ScreenContainer>
        <StackHeader title="Product" />
        {product.isPending ? (
          <LoadingState />
        ) : (
          <EmptyState icon="barcode-off" title="Product not found" message="It may have been removed." />
        )}
      </ScreenContainer>
    );
  }
  return (
    <ProductDetail
      product={product.data}
      initialMeal={isMealType(meal) ? meal : defaultMealFor(new Date().getHours())}
      date={date ?? todayLocal()}
    />
  );
}

function ProductDetail({ product, initialMeal, date }: { product: ProductRecord; initialMeal: MealType; date: string }) {
  const weight = useFoodUnit();
  const units = product.servingGrams ? [PRODUCT_SERVING_UNIT, weight] : [weight];
  const portion = usePortion(
    product.servingGrams ? { quantity: 1, unit: PRODUCT_SERVING_UNIT } : defaultPortion({ servingUnit: 'g' }, weight),
    product.servingGrams,
  );
  const [meal, setMeal] = useState(initialMeal);
  const favorite = useIsProductFavorite(product.id);
  const setFavorite = useSetProductFavorite();
  const log = useLogProduct();
  const isFav = favorite.data === true;
  const verification = productVerification(product);
  const preview = itemFromProduct(product, portion.quantity ?? 0, portion.unit);

  return (
    <ScreenContainer>
      <StackHeader
        title={product.name}
        right={
          <View style={styles.actions}>
            <IconButton
              icon="pencil-outline"
              label="Edit product"
              onPress={() => router.push({ pathname: '/food/product/edit', params: { productId: product.id } })}
            />
            <IconButton
              icon={isFav ? 'star' : 'star-outline'}
              color={isFav ? 'gold' : 'text'}
              label={isFav ? 'Remove from favorites' : 'Add to favorites'}
              onPress={() => setFavorite.mutate({ id: product.id, favorite: !isFav })}
            />
          </View>
        }
      />
      <View style={styles.head}>
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.image} contentFit="contain" accessibilityIgnoresInvertColors />
        ) : null}
        <View style={styles.meta}>
          {product.brand ? <AppText variant="bodyStrong">{product.brand}</AppText> : null}
          <AppText variant="caption">Barcode {product.barcode}</AppText>
          <VerificationBadge verification={verification} />
          <AppText variant="caption">
            {verification === 'user'
              ? 'Values entered by you.'
              : 'From the product label via Open Food Facts. Check it matches your pack.'}
          </AppText>
        </View>
      </View>

      <PortionFields portion={portion} units={units} />
      <NutritionSummary macros={preview} grams={preview.grams} />
      <AppText variant="caption">
        Per 100 g: {Math.round(product.kcalPer100g)} kcal · P {product.proteinPer100g} g · C {product.carbsPer100g} g · F{' '}
        {product.fatPer100g} g{product.servingGrams ? ` · 1 serving = ${formatGrams(product.servingGrams, weight)}` : ''}
      </AppText>

      <View style={styles.section}>
        <AppText variant="label">Meal · {dateLabel(date)}</AppText>
        <SegmentedControl value={meal} options={MEAL_OPTIONS} onChange={setMeal} accessibilityLabel="Meal" />
      </View>
      {log.isError ? <ErrorToast title="Couldn't add this product" message="Nothing was saved. Try again." /> : null}
      <Button
        label={`Add to ${MEAL_LABELS[meal].toLowerCase()}`}
        onPress={() =>
          portion.quantity != null &&
          log.mutate(
            { product, quantity: portion.quantity, unit: portion.unit, mealType: meal, localDate: date },
            {
              onSuccess: () => {
                loggedToast(meal, date);
                router.dismissTo(diaryOn(date));
              },
            },
          )
        }
        disabled={portion.quantity == null}
        loading={log.isPending}
        fullWidth
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row' },
  head: { flexDirection: 'row', gap: Space.lg, alignItems: 'flex-start' },
  image: { width: 72, height: 72, borderRadius: Radius.md },
  meta: { flex: 1, gap: Space.xs },
  section: { gap: Space.sm },
});
