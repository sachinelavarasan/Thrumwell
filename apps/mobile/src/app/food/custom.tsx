import { zodResolver } from '@hookform/resolvers/zod';
import type { FoodRecord } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  ErrorToast,
  FormInput,
  LoadingState,
  SegmentedControl,
  showToast,
} from '@/components/ui';
import { useArchiveCustomFood, useFood, useSaveCustomFood } from '@/features/food/queries';
import {
  customFoodDefaults,
  customFoodSchema,
  toCustomFoodInput,
  type CustomFoodFormInput,
  type CustomFoodFormOutput,
} from '@/features/food/schemas';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

export default function CustomFoodScreen() {
  const params = useLocalSearchParams<{ id?: string; meal?: string; date?: string; name?: string }>();
  const existing = useFood(params.id);
  const editing = !!params.id;

  return (
    <ScreenContainer>
      <StackHeader title={editing ? 'Edit food' : 'New food'} />
      {editing && existing.isPending ? (
        <LoadingState />
      ) : (
        <CustomFoodForm food={editing ? (existing.data ?? null) : null} params={params} />
      )}
    </ScreenContainer>
  );
}

function CustomFoodForm({ food, params }: { food: FoodRecord | null; params: { meal?: string; date?: string; name?: string } }) {
  const save = useSaveCustomFood();
  const archive = useArchiveCustomFood();
  const [confirming, setConfirming] = useState(false);
  const { control, handleSubmit } = useForm<CustomFoodFormInput, unknown, CustomFoodFormOutput>({
    resolver: zodResolver(customFoodSchema),
    defaultValues: customFoodDefaults(food, params.name ?? ''),
  });
  const basis = useWatch({ control, name: 'basis' });
  const unit = useWatch({ control, name: 'servingUnit' }).trim() || 'serving';
  const per = basis === 'serving' ? `per 1 ${unit}` : 'per 100 g';

  const submit = handleSubmit((values) =>
    save.mutate(
      { id: food?.id, input: toCustomFoodInput(values) },
      {
        onSuccess: (saved) => {
          showToast({ type: 'success', text1: 'Food saved' });
          if (food) goBackOr('/food');
          // From the add flow: go straight to logging the new food.
          else router.replace({ pathname: '/food/[foodId]', params: { foodId: saved.id, meal: params.meal, date: params.date } });
        },
      },
    ),
  );

  return (
    <>
      <FormInput control={control} name="name" label="Name" placeholder="e.g. Amma's sambar" autoCapitalize="sentences" />
      <View style={styles.row}>
        <View style={styles.flex}>
          <FormInput
            control={control}
            name="servingUnit"
            label="Serving unit"
            placeholder="piece, bowl, cup…"
            autoCapitalize="none"
          />
        </View>
        <View style={styles.flex}>
          <FormInput control={control} name="servingGrams" label="Serving size" keyboardType="decimal-pad" suffix="g" />
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="label">Nutrition values are</AppText>
        <Controller
          control={control}
          name="basis"
          render={({ field }) => (
            <SegmentedControl
              value={field.value}
              onChange={field.onChange}
              options={[
                { value: '100g', label: 'Per 100 g' },
                { value: 'serving', label: 'Per serving' },
              ]}
              accessibilityLabel="Nutrition values are"
            />
          )}
        />
      </View>

      <FormInput control={control} name="calories" label={`Calories ${per}`} keyboardType="decimal-pad" suffix="kcal" />
      <View style={styles.row}>
        <View style={styles.flex}>
          <FormInput control={control} name="protein" label="Protein" keyboardType="decimal-pad" suffix="g" placeholder="0" />
        </View>
        <View style={styles.flex}>
          <FormInput control={control} name="carbs" label="Carbs" keyboardType="decimal-pad" suffix="g" placeholder="0" />
        </View>
      </View>
      <View style={styles.row}>
        <View style={styles.flex}>
          <FormInput control={control} name="fat" label="Fat" keyboardType="decimal-pad" suffix="g" placeholder="0" />
        </View>
        <View style={styles.flex}>
          <FormInput control={control} name="fiber" label="Fiber" keyboardType="decimal-pad" suffix="g" placeholder="0" />
        </View>
      </View>
      <AppText variant="caption">Saved on this device and marked as user-entered. Values are stored per 100 g.</AppText>

      {save.isError ? <ErrorToast title="Couldn't save this food" message="Nothing was changed. Try again." /> : null}
      <Button label={food ? 'Save changes' : 'Save food'} onPress={submit} loading={save.isPending} fullWidth />
      {food ? (
        <>
          <Button label="Delete food" variant="danger" icon="trash-can-outline" onPress={() => setConfirming(true)} fullWidth />
          <ConfirmationDialog
            visible={confirming}
            title="Delete this food?"
            message="It disappears from search. Entries you already logged keep their values."
            confirmLabel="Delete"
            destructive
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              archive.mutate(food.id, {
                onSuccess: () => {
                  showToast({ type: 'success', text1: 'Food deleted' });
                  router.dismissTo('/food');
                },
              });
            }}
          />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Space.md },
  flex: { flex: 1 },
  section: { gap: Space.sm },
});
