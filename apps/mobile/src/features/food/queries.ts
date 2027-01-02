import { itemFromFood, type CustomFoodInput, type FoodLogSource, type FoodRecord, type LogItemInput, type MealType } from '@thrumwell/db';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';

import { eatenAtFor } from './format';

/**
 * React Query over the local food/diary/template repositories. Reads are
 * synchronous SQLite calls; mutations invalidate the affected roots so every
 * screen (diary totals, recents, favorites) re-reads.
 */
export const foodKeys = {
  diary: ['diary'] as const,
  day: (date: string) => ['diary', 'day', date] as const,
  week: (from: string, to: string) => ['diary', 'week', from, to] as const,
  streak: (today: string) => ['diary', 'streak', today] as const,
  item: (id: string) => ['diary', 'item', id] as const,
  portions: ['diary', 'portions'] as const,
  previousMeals: (meal: MealType, before: string) => ['diary', 'previous-meals', meal, before] as const,
  food: ['food'] as const,
  search: (q: string) => ['food', 'search', q] as const,
  detail: (id: string) => ['food', 'detail', id] as const,
  isFavorite: (id: string) => ['food', 'is-favorite', id] as const,
  recent: ['food', 'recent'] as const,
  favorites: ['food', 'favorites'] as const,
  custom: ['food', 'custom'] as const,
  templates: ['templates'] as const,
  template: (id: string) => ['templates', id] as const,
};

type Root = typeof foodKeys.diary | typeof foodKeys.food | typeof foodKeys.templates;

function useInvalidate(...roots: Root[]) {
  const qc = useQueryClient();
  return () => Promise.all(roots.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export interface MealTarget {
  localDate: string;
  mealType: MealType;
}

// ───────────────────────────── reads ─────────────────────────────

/** Keeps the last day on screen while the next one loads, so the page updates in place instead of blinking. */
export function useDay(localDate: string) {
  const { diary } = useRepositories();
  return useQuery({ queryKey: foodKeys.day(localDate), queryFn: () => diary.day(localDate), placeholderData: keepPreviousData });
}

/** Calories per day for the diary's week strip; refreshed by every diary change. */
export function useDiaryWeek(from: string, to: string) {
  const { reports } = useRepositories();
  return useQuery({
    queryKey: foodKeys.week(from, to),
    queryFn: () => reports.days(from, to).map(({ localDate, calories }) => ({ localDate, calories })),
    placeholderData: keepPreviousData,
  });
}

/** Consecutive days with food logged; refreshed by every diary change. */
export function useLoggingStreak(today: string) {
  const { diary } = useRepositories();
  return useQuery({ queryKey: foodKeys.streak(today), queryFn: () => diary.loggingStreak(today) });
}

/** The last portions each food and product was logged in. */
export function useRecentPortions() {
  const { diary } = useRepositories();
  return useQuery({ queryKey: foodKeys.portions, queryFn: () => diary.recentPortions() });
}

/** Earlier meals of this type that can be logged again. */
export function usePreviousMeals(mealType: MealType, before: string) {
  const { diary } = useRepositories();
  return useQuery({ queryKey: foodKeys.previousMeals(mealType, before), queryFn: () => diary.previousMeals(mealType, before) });
}

export function useLogItem(id: string) {
  const { diary } = useRepositories();
  return useQuery({ queryKey: foodKeys.item(id), queryFn: () => diary.getItem(id) });
}

export function useFoodSearch(query: string) {
  const { foods } = useRepositories();
  const q = query.trim();
  return useQuery({
    queryKey: foodKeys.search(q),
    queryFn: () => foods.search(q),
    enabled: q.length > 0,
    placeholderData: (prev) => prev,
  });
}

export function useFood(id: string | null | undefined) {
  const { foods } = useRepositories();
  return useQuery({
    queryKey: foodKeys.detail(id ?? ''),
    queryFn: () => foods.get(id!),
    enabled: !!id,
  });
}

export function useIsFavorite(id: string) {
  const { foods } = useRepositories();
  return useQuery({ queryKey: foodKeys.isFavorite(id), queryFn: () => foods.isFavorite(id) });
}

export function useRecentFoods() {
  const { foods } = useRepositories();
  return useQuery({ queryKey: foodKeys.recent, queryFn: () => foods.recent(10) });
}

export function useFavoriteFoods() {
  const { foods } = useRepositories();
  return useQuery({ queryKey: foodKeys.favorites, queryFn: () => foods.favorites() });
}

export function useCustomFoods() {
  const { foods } = useRepositories();
  return useQuery({ queryKey: foodKeys.custom, queryFn: () => foods.customFoods() });
}

export function useTemplates() {
  const { templates } = useRepositories();
  return useQuery({ queryKey: foodKeys.templates, queryFn: () => templates.list() });
}

export function useTemplate(id: string) {
  const { templates } = useRepositories();
  return useQuery({ queryKey: foodKeys.template(id), queryFn: () => templates.get(id) });
}

// ─────────────────────────── diary writes ───────────────────────────

export function useLogFood() {
  const { diary } = useRepositories();
  const invalidate = useInvalidate(foodKeys.diary, foodKeys.food);
  return useMutation({
    mutationFn: async (v: MealTarget & { food: FoodRecord; quantity: number; unit: string }) =>
      diary.addEntry({
        localDate: v.localDate,
        eatenAt: eatenAtFor(v.localDate),
        mealType: v.mealType,
        source: 'manual',
        items: [itemFromFood(v.food, v.quantity, v.unit)],
      }),
    onSuccess: invalidate,
  });
}

/** Log several foods as one entry. */
export function useLogItems() {
  const { diary, templates } = useRepositories();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: MealTarget & { items: readonly LogItemInput[]; source: FoodLogSource; templateIds: readonly string[] }) => {
      const id = diary.addEntry({
        localDate: v.localDate,
        eatenAt: eatenAtFor(v.localDate),
        mealType: v.mealType,
        source: v.source,
        items: v.items,
      });
      templates.markUsed(v.templateIds);
      return id;
    },
    onSuccess: () =>
      Promise.all(
        [foodKeys.diary, foodKeys.food, foodKeys.templates, ['products']].map((queryKey) => qc.invalidateQueries({ queryKey })),
      ),
  });
}

export function useUpdateLogItem() {
  const { diary } = useRepositories();
  const invalidate = useInvalidate(foodKeys.diary);
  return useMutation({
    mutationFn: async (v: { id: string; quantity: number; unit: string }) => diary.updateItemQuantity(v.id, v.quantity, v.unit),
    onSuccess: invalidate,
  });
}

export function useDeleteLogItem() {
  const { diary } = useRepositories();
  const invalidate = useInvalidate(foodKeys.diary, foodKeys.food);
  return useMutation({
    mutationFn: async (id: string) => diary.deleteItem(id),
    onSuccess: invalidate,
  });
}

export function useCopyMeal() {
  const { diary } = useRepositories();
  const invalidate = useInvalidate(foodKeys.diary, foodKeys.food);
  return useMutation({
    mutationFn: async (v: { from: MealTarget; to: MealTarget }) =>
      diary.copyMeal(v.from, { ...v.to, eatenAt: eatenAtFor(v.to.localDate) }),
    onSuccess: invalidate,
  });
}

// ─────────────────────────── foods ───────────────────────────

export function useSetFavorite() {
  const { foods } = useRepositories();
  const invalidate = useInvalidate(foodKeys.food);
  return useMutation({
    mutationFn: async (v: { id: string; favorite: boolean }) => foods.setFavorite(v.id, v.favorite),
    onSuccess: invalidate,
  });
}

export function useSaveCustomFood() {
  const { foods } = useRepositories();
  const invalidate = useInvalidate(foodKeys.food);
  return useMutation({
    mutationFn: async (v: { id?: string; input: CustomFoodInput }) =>
      v.id ? foods.updateCustom(v.id, v.input) : foods.createCustom(v.input),
    onSuccess: invalidate,
  });
}

export function useArchiveCustomFood() {
  const { foods } = useRepositories();
  const invalidate = useInvalidate(foodKeys.food);
  return useMutation({
    mutationFn: async (id: string) => foods.archiveCustom(id),
    onSuccess: invalidate,
  });
}

// ─────────────────────────── templates ───────────────────────────

export function useSaveMealAsTemplate() {
  const { templates } = useRepositories();
  const invalidate = useInvalidate(foodKeys.templates);
  return useMutation({
    mutationFn: async (v: MealTarget & { name: string }) => templates.createFromMeal(v.name, v.localDate, v.mealType),
    onSuccess: invalidate,
  });
}

export function useLogTemplate() {
  const { templates } = useRepositories();
  const invalidate = useInvalidate(foodKeys.diary, foodKeys.food, foodKeys.templates);
  return useMutation({
    mutationFn: async (v: MealTarget & { id: string; servings: number }) =>
      templates.log(v.id, { localDate: v.localDate, mealType: v.mealType, eatenAt: eatenAtFor(v.localDate) }, v.servings),
    onSuccess: invalidate,
  });
}

export function useSetTemplateFavorite() {
  const { templates } = useRepositories();
  const invalidate = useInvalidate(foodKeys.templates);
  return useMutation({
    mutationFn: async (v: { id: string; favorite: boolean }) => templates.setFavorite(v.id, v.favorite),
    onSuccess: invalidate,
  });
}

export function useDeleteTemplate() {
  const { templates } = useRepositories();
  const invalidate = useInvalidate(foodKeys.templates);
  return useMutation({
    mutationFn: async (id: string) => templates.delete(id),
    onSuccess: invalidate,
  });
}
