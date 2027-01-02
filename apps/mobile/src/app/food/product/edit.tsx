import { zodResolver } from '@hookform/resolvers/zod';
import type { ProductRecord } from '@thrumwell/db';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorToast, FormInput, LoadingState, showToast } from '@/components/ui';
import { useProduct, useSaveProduct } from '@/features/food/product-queries';
import {
  productDefaults,
  productSchema,
  toProductInput,
  type ProductFormInput,
  type ProductFormOutput,
} from '@/features/food/product-schema';
import { Space } from '@/theme/tokens';

/** Add a product by hand (not found / offline) or correct a looked-up one. */
export default function EditProductScreen() {
  const params = useLocalSearchParams<{ productId?: string; barcode?: string; meal?: string; date?: string }>();
  const existing = useProduct(params.productId);
  const editing = !!params.productId;
  return (
    <ScreenContainer>
      <StackHeader title={editing ? 'Edit product' : 'Add product'} />
      {editing && existing.isPending ? (
        <LoadingState />
      ) : (
        <ProductForm product={editing ? (existing.data ?? null) : null} params={params} />
      )}
    </ScreenContainer>
  );
}

function ProductForm({
  product,
  params,
}: {
  product: ProductRecord | null;
  params: { barcode?: string; meal?: string; date?: string };
}) {
  const save = useSaveProduct();
  const { control, handleSubmit } = useForm<ProductFormInput, unknown, ProductFormOutput>({
    resolver: zodResolver(productSchema),
    defaultValues: productDefaults(product, params.barcode ?? ''),
  });

  const submit = handleSubmit((v) =>
    save.mutate(toProductInput(v), {
      onSuccess: (saved) => {
        showToast({ type: 'success', text1: 'Product saved' });
        if (product) router.back();
        else
          router.replace({
            pathname: '/food/product/[productId]',
            params: { productId: saved.id, meal: params.meal, date: params.date },
          });
      },
    }),
  );

  return (
    <>
      <FormInput control={control} name="barcode" label="Barcode" keyboardType="number-pad" editable={!product} />
      <FormInput control={control} name="name" label="Product name" autoCapitalize="sentences" />
      <FormInput control={control} name="brand" label="Brand (optional)" autoCapitalize="words" />
      <FormInput control={control} name="servingGrams" label="Serving size (optional)" keyboardType="decimal-pad" suffix="g" />
      <AppText variant="label">Nutrition per 100 g (from the label)</AppText>
      <FormInput control={control} name="calories" label="Calories" keyboardType="decimal-pad" suffix="kcal" />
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
      <AppText variant="caption">
        Saved on this device and marked as user-entered. A later scan won&apos;t overwrite your values.
      </AppText>
      {save.isError ? <ErrorToast title="Couldn't save this product" message="Nothing was changed. Try again." /> : null}
      <Button label="Save product" onPress={submit} loading={save.isPending} fullWidth />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Space.md },
  flex: { flex: 1 },
});
