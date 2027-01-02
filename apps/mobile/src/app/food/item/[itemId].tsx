import { itemFromFood, scaleLogItem, type FoodLogItem, type FoodRecord } from '@thrumwell/db';
import { gramsPerUnit, isWeightUnit } from '@thrumwell/nutrition-core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ConfirmationDialog, EmptyState, ErrorToast, LoadingState, showToast } from '@/components/ui';
import { NutritionSummary, VerificationBadge } from '@/features/food/components';
import { PortionFields, unitsFor, usePortion } from '@/features/food/portion';
import { useDeleteLogItem, useFood, useLogItem, useUpdateLogItem } from '@/features/food/queries';
import { useFoodUnit } from '@/features/settings/use-settings';
import { goBackOr } from '@/lib/navigation';

export default function EditLogItemScreen() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  const item = useLogItem(itemId);
  const food = useFood(item.data?.foodItemId);
  const waitingForFood = !!item.data?.foodItemId && food.isPending;

  return (
    <ScreenContainer>
      <StackHeader title={item.data?.name ?? 'Logged food'} />
      {item.isPending || waitingForFood ? (
        <LoadingState />
      ) : !item.data ? (
        <EmptyState icon="food-off-outline" title="Entry not found" message="It may have been deleted." />
      ) : (
        <EditItem item={item.data} food={food.data ?? null} />
      )}
    </ScreenContainer>
  );
}

function EditItem({ item, food }: { item: FoodLogItem; food: FoodRecord | null }) {
  const weight = useFoodUnit();
  // Without its database food (AI, product, or the food was deleted) the item
  // keeps its logged unit plus the weight unit, and nutrition rescales from
  // the snapshot by grams.
  const servingGrams = food
    ? food.servingGrams
    : isWeightUnit(item.unit)
      ? 0
      : item.quantity > 0
        ? item.grams / item.quantity
        : 0;
  const portion = usePortion({ quantity: item.quantity, unit: item.unit }, servingGrams);
  const units = [...new Set(food ? [...unitsFor(food, weight), item.unit] : [item.unit, weight])];
  const update = useUpdateLogItem();
  const remove = useDeleteLogItem();
  const [confirming, setConfirming] = useState(false);

  const q = portion.quantity ?? 0;
  const grams = q * gramsPerUnit(portion.unit, servingGrams);
  const preview = food ? itemFromFood(food, q, portion.unit) : scaleLogItem(item, item.grams > 0 ? grams / item.grams : 0);

  return (
    <>
      <View style={styles.meta}>
        <VerificationBadge verification={item.verification} />
      </View>
      <PortionFields portion={portion} units={units} />
      <NutritionSummary macros={preview} grams={preview.grams} />
      {update.isError || remove.isError ? (
        <ErrorToast title="Couldn't save that change" message="Your entry was not changed." />
      ) : null}
      <Button
        label="Save"
        onPress={() =>
          portion.quantity != null &&
          update.mutate({ id: item.id, quantity: portion.quantity, unit: portion.unit }, {
            onSuccess: () => {
              showToast({ type: 'success', text1: 'Entry updated' });
              goBackOr('/food');
            },
          })
        }
        disabled={portion.quantity == null}
        loading={update.isPending}
        fullWidth
      />
      <Button label="Delete entry" variant="danger" icon="trash-can-outline" onPress={() => setConfirming(true)} fullWidth />
      <AppText variant="caption" align="center">
        Changes only affect this entry, not the food itself.
      </AppText>
      <ConfirmationDialog
        visible={confirming}
        title="Delete this entry?"
        message={`${item.name} will be removed from your diary.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          remove.mutate(item.id, {
            onSuccess: () => {
              showToast({ type: 'success', text1: 'Entry deleted' });
              goBackOr('/food');
            },
          });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row' },
});
