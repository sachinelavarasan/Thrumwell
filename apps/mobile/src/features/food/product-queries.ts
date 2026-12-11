import { itemFromProduct, type ProductInput, type ProductRecord } from '@thrumwell/db';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { lookupBarcode } from '@/services/barcode/lookup';

import { eatenAtFor } from './format';
import { foodKeys, type MealTarget } from './queries';

export const productKeys = {
  root: ['products'] as const,
  detail: (id: string) => ['products', 'detail', id] as const,
  isFavorite: (id: string) => ['products', 'is-favorite', id] as const,
  recent: ['products', 'recent'] as const,
  favorites: ['products', 'favorites'] as const,
};

function useInvalidateProducts() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: productKeys.root });
}

export function useProduct(id: string | undefined) {
  const { products } = useRepositories();
  return useQuery({ queryKey: productKeys.detail(id ?? ''), queryFn: () => products.get(id!), enabled: !!id });
}

export function useIsProductFavorite(id: string) {
  const { products } = useRepositories();
  return useQuery({ queryKey: productKeys.isFavorite(id), queryFn: () => products.isFavorite(id) });
}

export function useRecentProducts() {
  const { products } = useRepositories();
  return useQuery({ queryKey: productKeys.recent, queryFn: () => products.recent(8) });
}

export function useFavoriteProducts() {
  const { products } = useRepositories();
  return useQuery({ queryKey: productKeys.favorites, queryFn: () => products.favorites() });
}

/** Cache-first barcode lookup (Open Food Facts only when needed and online). */
export function useLookupBarcode() {
  const { products } = useRepositories();
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationFn: (code: string) => lookupBarcode(code, products),
    onSuccess: (r) => (r.status === 'found' && !r.fromCache ? invalidate() : undefined),
  });
}

export function useSetProductFavorite() {
  const { products } = useRepositories();
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationFn: async (v: { id: string; favorite: boolean }) => products.setFavorite(v.id, v.favorite),
    onSuccess: invalidate,
  });
}

export function useSaveProduct() {
  const { products } = useRepositories();
  const invalidate = useInvalidateProducts();
  return useMutation({
    mutationFn: async (input: ProductInput) => products.saveManual(input),
    onSuccess: invalidate,
  });
}

export function useLogProduct() {
  const { diary } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: MealTarget & { product: ProductRecord; quantity: number; unit: string }) =>
      diary.addEntry({
        localDate: v.localDate,
        eatenAt: eatenAtFor(v.localDate),
        mealType: v.mealType,
        source: 'barcode',
        items: [itemFromProduct(v.product, v.quantity, v.unit)],
      }),
    onSuccess: () =>
      Promise.all([qc.invalidateQueries({ queryKey: foodKeys.diary }), qc.invalidateQueries({ queryKey: productKeys.root })]),
  });
}
