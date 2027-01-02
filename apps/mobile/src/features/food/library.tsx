import type { FoodRecord, MealTemplate, ProductRecord } from '@thrumwell/db';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  EmptyState,
  Icon,
  IconButton,
  ListRow,
  PressableScale,
  SectionHeader,
  SegmentedControl,
  Surface,
} from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Border, Radius, Space } from '@/theme/tokens';

import { formatKcal, formatQuantity, servingOf } from './format';
import { useFavoriteProducts, useRecentProducts, useSetProductFavorite } from './product-queries';
import { useCustomFoods, useFavoriteFoods, useFoodSearch, useRecentFoods, useSetFavorite } from './queries';
import type { TrayPick } from './tray';

/** Lets rows be picked into a tray, next to opening them. Without it a list only opens. */
export interface Picker {
  has: (id: string) => boolean;
  toggle: (pick: TrayPick) => void;
  food: (f: FoodRecord) => TrayPick;
  product: (p: ProductRecord) => TrayPick;
  meal: (t: MealTemplate) => TrayPick;
}

/** A row that opens the food, with a button beside it that picks it in the portion shown. */
export function PickRow({
  pick,
  subtitle,
  picker,
  onPress,
  last,
}: {
  pick: TrayPick;
  subtitle?: string;
  picker: Picker;
  onPress: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  const picked = picker.has(pick.id);
  const only = pick.source === 'manual' || pick.source === 'barcode' ? pick.lines[0]?.item : null;
  const kcal = pick.lines.reduce((s, l) => s + l.item.calories, 0);
  const portion = only ? formatQuantity(only.quantity, only.unit) : undefined;
  return (
    <View style={[styles.pickRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <View style={styles.pickText}>
        <ListRow
          title={pick.name}
          subtitle={[subtitle, portion].filter(Boolean).join(' · ') || undefined}
          trailing={
            <AppText variant="bodySecondary" numeric>
              {formatKcal(kcal)}
            </AppText>
          }
          onPress={onPress}
          last
        />
      </View>
      <IconButton
        icon={picked ? 'check-circle' : 'plus-circle-outline'}
        color="accent"
        label={picked ? `Unpick ${pick.name}` : `Pick ${pick.name}`}
        onPress={() => picker.toggle(pick)}
      />
    </View>
  );
}

/** A food or product in the library: opens it, with a star beside it that keeps it as a favorite. */
function LibraryRow({
  name,
  detail,
  starred,
  onPress,
  onStar,
  last,
}: {
  name: string;
  detail: string;
  starred: boolean;
  onPress: () => void;
  onStar: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.libraryRow, !last && { borderBottomWidth: Border.width, borderBottomColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${detail}`}
        onPress={onPress}
        style={({ pressed }) => [styles.libraryText, pressed && { opacity: 0.6 }]}>
        <View style={styles.text}>
          <AppText variant="bodyStrong">{name}</AppText>
          <AppText variant="bodySecondary" numeric>
            {detail}
          </AppText>
        </View>
        <Icon name="chevron-right" size={20} color="textSecondary" />
      </Pressable>
      <IconButton
        icon={starred ? 'star' : 'star-outline'}
        color="accent"
        filled
        label={starred ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
        onPress={onStar}
      />
    </View>
  );
}

/** Foods and scanned products as one open list. */
function LibraryList({
  foods,
  products = [],
  onOpenFood,
  onOpenProduct,
}: {
  foods: readonly FoodRecord[];
  products?: readonly ProductRecord[];
  onOpenFood: (f: FoodRecord) => void;
  onOpenProduct?: (p: ProductRecord) => void;
}) {
  const weight = useFoodUnit();
  const starredFoods = useFavoriteFoods().data;
  const starredProducts = useFavoriteProducts().data;
  const starFood = useSetFavorite();
  const starProduct = useSetProductFavorite();
  const rows = [
    ...foods.map((f) => {
      const s = servingOf(f, weight);
      const starred = !!starredFoods?.some((x) => x.id === f.id);
      return {
        key: `food:${f.id}`,
        name: f.name,
        detail: `${s.label} · ${formatKcal(s.kcal)}`,
        starred,
        onPress: () => onOpenFood(f),
        onStar: () => starFood.mutate({ id: f.id, favorite: !starred }),
      };
    }),
    ...products.map((p) => {
      const starred = !!starredProducts?.some((x) => x.id === p.id);
      return {
        key: `product:${p.id}`,
        name: p.name,
        detail: `${p.brand ? `${p.brand} · ` : ''}${Math.round(p.kcalPer100g)} kcal per 100 g`,
        starred,
        onPress: () => onOpenProduct?.(p),
        onStar: () => starProduct.mutate({ id: p.id, favorite: !starred }),
      };
    }),
  ];
  return (
    <View>
      {rows.map(({ key, ...row }, i) => (
        <LibraryRow key={key} {...row} last={i === rows.length - 1} />
      ))}
    </View>
  );
}

type Filter = 'all' | 'favorites' | 'recent' | 'mine';
const FILTERS: { value: Filter; label: string; none: string }[] = [
  {
    value: 'all',
    label: 'All',
    none: 'Search the built-in food list (Indian and everyday foods). Foods you log, favorite or save as meals will show up here.',
  },
  { value: 'favorites', label: 'Favorites', none: 'No favorites yet. Tap the star beside a food to keep it here.' },
  { value: 'recent', label: 'Recent', none: 'Nothing recent yet. Foods you log show up here.' },
  { value: 'mine', label: 'My foods', none: 'No foods of your own yet. Create one below.' },
];

const unique = <T extends { id: string }>(list: readonly T[]) =>
  list.filter((x, i) => list.findIndex((y) => y.id === x.id) === i);

/** The user's foods and scanned products on the Food tab, all together or narrowed to one kind. */
export function FoodLibrary({
  onOpenFood,
  onOpenProduct,
}: {
  onOpenFood: (f: FoodRecord) => void;
  onOpenProduct: (p: ProductRecord) => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const favorites = useFavoriteFoods().data;
  const recent = useRecentFoods().data;
  const custom = useCustomFoods().data;
  const favoriteProducts = useFavoriteProducts().data;
  const recentProducts = useRecentProducts().data;
  if (!favorites || !recent || !custom || !favoriteProducts || !recentProducts) return null;

  const foods = { all: unique([...favorites, ...recent, ...custom]), favorites, recent, mine: custom }[filter];
  const products = {
    all: unique([...favoriteProducts, ...recentProducts]),
    favorites: favoriteProducts,
    recent: recentProducts,
    mine: [],
  }[filter];
  const { label, none } = FILTERS.find((f) => f.value === filter)!;
  return (
    <>
      <SegmentedControl value={filter} options={FILTERS} onChange={setFilter} accessibilityLabel="Show" />
      <View>
        <SectionHeader title={filter === 'all' ? 'Food library' : label} />
        {foods.length + products.length > 0 ? (
          <LibraryList foods={foods} products={products} onOpenFood={onOpenFood} onOpenProduct={onOpenProduct} />
        ) : (
          <AppText variant="bodySecondary">{none}</AppText>
        )}
      </View>
    </>
  );
}

/** Foods to pick into a tray when there is one, else to open. */
function FoodList({ foods, onOpen, picker }: { foods: readonly FoodRecord[]; onOpen: (f: FoodRecord) => void; picker?: Picker }) {
  if (!picker) return <LibraryList foods={foods} onOpenFood={onOpen} />;
  return (
    <Surface padded={false}>
      {foods.map((f, i) => (
        <PickRow key={f.id} pick={picker.food(f)} picker={picker} onPress={() => onOpen(f)} last={i === foods.length - 1} />
      ))}
    </Surface>
  );
}

export function SearchResults({
  query,
  onOpen,
  onCreate,
  picker,
}: {
  query: string;
  onOpen: (f: FoodRecord) => void;
  /** Left out while foods are picked: leaving the page would drop them. */
  onCreate?: () => void;
  picker?: Picker;
}) {
  const results = useFoodSearch(query);
  if (!results.data) return null;
  if (results.data.length === 0) {
    return (
      <EmptyState
        icon="food-off-outline"
        title={`No foods match “${query.trim()}”`}
        message={onCreate ? 'Try a shorter or different name, or add it as your own food.' : 'Try a shorter or different name.'}
        actionLabel={onCreate ? 'Create custom food' : undefined}
        onAction={onCreate}
      />
    );
  }
  return (
    <View style={styles.results}>
      <AppText variant="label">{results.data.length === 1 ? '1 result' : `${results.data.length} results`}</AppText>
      <FoodList foods={results.data} onOpen={onOpen} picker={picker} />
    </View>
  );
}

/** On Add food: favorites, recent foods, scanned products and the user's own foods, to pick from. Sections with nothing in them are left out. */
export function MyFoods({
  onOpenFood,
  onOpenProduct,
  hasMeals = false,
  picker,
}: {
  onOpenFood: (f: FoodRecord) => void;
  onOpenProduct: (p: ProductRecord) => void;
  /** Saved meals are listed above, so an empty library needs no explanation. */
  hasMeals?: boolean;
  picker: Picker;
}) {
  const favorites = useFavoriteFoods().data;
  const recent = useRecentFoods().data;
  const custom = useCustomFoods().data;
  const favoriteProducts = useFavoriteProducts().data;
  const recentProducts = useRecentProducts().data;
  if (!favorites || !recent || !custom || !favoriteProducts || !recentProducts) return null;

  // Favourite products first, then other recent products, without repeats.
  const products = unique([...favoriteProducts, ...recentProducts]);

  if (!favorites.length && !recent.length && !custom.length && !products.length) {
    return hasMeals ? null : (
      <AppText variant="bodySecondary">
        Search the built-in food list (Indian and everyday foods). Foods you log, favorite or save as meals will show up here.
      </AppText>
    );
  }
  return (
    <>
      {favorites.length ? (
        <View>
          <SectionHeader title="Favorites" />
          <FoodList foods={favorites} onOpen={onOpenFood} picker={picker} />
        </View>
      ) : null}
      {recent.length ? (
        <View>
          <SectionHeader title="Recent" />
          <FoodList foods={recent} onOpen={onOpenFood} picker={picker} />
        </View>
      ) : null}
      {products.length ? (
        <View>
          <SectionHeader title="Products" />
          <Surface padded={false}>
            {products.map((p, i) => (
              <PickRow
                key={p.id}
                pick={picker.product(p)}
                subtitle={p.brand ?? undefined}
                picker={picker}
                onPress={() => onOpenProduct(p)}
                last={i === products.length - 1}
              />
            ))}
          </Surface>
        </View>
      ) : null}
      {custom.length ? (
        <View>
          <SectionHeader title="My foods" />
          <FoodList foods={custom} onOpen={onOpenFood} picker={picker} />
        </View>
      ) : null}
    </>
  );
}

/** Saved meals, each with what is in it. */
export function SavedMeals({
  meals,
  onOpen,
  picker,
}: {
  meals: readonly MealTemplate[];
  onOpen: (t: MealTemplate) => void;
  picker?: Picker;
}) {
  const { colors } = useTheme();
  if (picker) {
    return (
      <Surface padded={false}>
        {meals.map((t, i) => (
          <PickRow
            key={t.id}
            pick={picker.meal(t)}
            subtitle={t.items.map((it) => it.name).join(', ')}
            picker={picker}
            onPress={() => onOpen(t)}
            last={i === meals.length - 1}
          />
        ))}
      </Surface>
    );
  }
  return (
    <View style={styles.meals}>
      {meals.map((t) => {
        const kcal = formatKcal(t.items.reduce((s, it) => s + it.calories, 0));
        const protein = `${Math.round(t.items.reduce((s, it) => s + it.proteinG, 0))} g protein`;
        const more = t.items.length - SHOWN;
        return (
          <PressableScale
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}${t.isFavorite ? ', favorite' : ''}, ${kcal}, ${protein}, ${t.items.map((it) => it.name).join(', ')}`}
            accessibilityHint="Opens the meal to log it"
            onPress={() => onOpen(t)}>
            <Surface>
              <View style={styles.mealHead}>
                <View style={styles.text}>
                  <AppText variant="h2">{t.name}</AppText>
                  <AppText variant="bodySecondary" numeric>
                    {kcal} · {protein}
                  </AppText>
                </View>
                {t.isFavorite ? <Icon name="star" size={20} color="accent" /> : null}
              </View>
              {t.items.slice(0, SHOWN).map((it, i) => (
                <View key={i} style={[styles.mealItem, i > 0 && { borderTopWidth: Border.width, borderTopColor: colors.border }]}>
                  <View style={styles.text}>
                    <AppText variant="bodyStrong">{it.name}</AppText>
                    <AppText variant="bodySecondary" numeric>
                      {formatQuantity(it.quantity, it.unit)}
                    </AppText>
                  </View>
                  <AppText variant="label" color="text" numeric>
                    {formatKcal(it.calories)}
                  </AppText>
                </View>
              ))}
              <View style={styles.mealFoot}>
                <View style={[styles.logPill, { backgroundColor: colors.surfaceMuted }]}>
                  <Icon name="plus" size={18} color="accent" />
                  <AppText variant="label" color="accent">
                    Log meal
                  </AppText>
                </View>
                {more > 0 ? <AppText variant="bodySecondary">and {more} more</AppText> : null}
              </View>
            </Surface>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Foods listed on a saved meal's card before it says how many more there are. */
const SHOWN = 4;

const styles = StyleSheet.create({
  results: { gap: Space.sm },
  pickRow: { flexDirection: 'row', alignItems: 'center', paddingRight: Space.sm },
  pickText: { flex: 1 },
  libraryRow: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  libraryText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.md },
  meals: { gap: Space.md },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginBottom: Space.xs },
  mealItem: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: Space.sm + 2 },
  mealFoot: { flexDirection: 'row', alignItems: 'center', gap: Space.md, marginTop: Space.sm },
  logPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: 44,
    paddingHorizontal: Space.lg,
    borderRadius: Radius.pill,
  },
  text: { flex: 1, gap: 2 },
});
