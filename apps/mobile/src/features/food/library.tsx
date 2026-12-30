import type { FoodRecord, MealTemplate, ProductRecord } from '@thrumwell/db';
import { StyleSheet, View } from 'react-native';

import { AppText, EmptyState, Icon, IconBadge, ListRow, PressableScale, SectionHeader, Shelf, Surface, Tile } from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

import { FoodRow } from './components';
import { formatKcal, servingOf } from './format';
import { useFavoriteProducts, useRecentProducts } from './product-queries';
import { useCustomFoods, useFavoriteFoods, useFoodSearch, useRecentFoods } from './queries';

/** What the user can log from: search results, their foods and their saved meals. Shared by the Food tab and Add food. */

export function FoodList({ foods, onOpen }: { foods: readonly FoodRecord[]; onOpen: (f: FoodRecord) => void }) {
  return (
    <Surface padded={false}>
      {foods.map((f, i) => (
        <FoodRow key={f.id} food={f} onPress={() => onOpen(f)} last={i === foods.length - 1} />
      ))}
    </Surface>
  );
}

export function SearchResults({
  query,
  onOpen,
  onCreate,
}: {
  query: string;
  onOpen: (f: FoodRecord) => void;
  onCreate: () => void;
}) {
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
    <View style={styles.results}>
      <AppText variant="label">{results.data.length === 1 ? '1 result' : `${results.data.length} results`}</AppText>
      <FoodList foods={results.data} onOpen={onOpen} />
    </View>
  );
}

/** Favorites, recent foods, scanned products and the user's own foods. Sections with nothing in them are left out. */
export function MyFoods({
  onOpenFood,
  onOpenProduct,
  hasMeals = false,
}: {
  onOpenFood: (f: FoodRecord) => void;
  onOpenProduct: (p: ProductRecord) => void;
  /** Saved meals are listed above, so an empty library needs no explanation. */
  hasMeals?: boolean;
}) {
  const weight = useFoodUnit();
  const favorites = useFavoriteFoods().data;
  const recent = useRecentFoods().data;
  const custom = useCustomFoods().data;
  const favoriteProducts = useFavoriteProducts().data;
  const recentProducts = useRecentProducts().data;
  if (!favorites || !recent || !custom || !favoriteProducts || !recentProducts) return null;

  // Favourite products first, then other recent products, without repeats.
  const products = [...favoriteProducts, ...recentProducts].filter((p, i, all) => all.findIndex((q) => q.id === p.id) === i);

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
          <Shelf>
            {favorites.map((f) => {
              const s = servingOf(f, weight);
              return (
                <Tile
                  key={f.id}
                  icon="star"
                  tone="gold"
                  label={f.name}
                  value={String(s.kcal)}
                  unit="kcal"
                  caption={s.label}
                  accessibilityLabel={`${f.name}, ${s.kcal} kcal, ${s.label}`}
                  onPress={() => onOpenFood(f)}
                />
              );
            })}
          </Shelf>
        </View>
      ) : null}
      {recent.length ? (
        <View>
          <SectionHeader title="Recent" />
          <FoodList foods={recent} onOpen={onOpenFood} />
        </View>
      ) : null}
      {products.length ? (
        <View>
          <SectionHeader title="Products" />
          <Surface padded={false}>
            {products.map((p, i) => {
              const starred = favoriteProducts.some((f) => f.id === p.id);
              return (
                <ListRow
                  key={p.id}
                  title={p.name}
                  subtitle={`${p.brand ? `${p.brand} · ` : ''}${Math.round(p.kcalPer100g)} kcal per 100 g`}
                  icon={starred ? 'star' : 'barcode'}
                  iconColor={starred ? 'gold' : 'textSecondary'}
                  onPress={() => onOpenProduct(p)}
                  last={i === products.length - 1}
                />
              );
            })}
          </Surface>
        </View>
      ) : null}
      {custom.length ? (
        <View>
          <SectionHeader title="My foods" />
          <FoodList foods={custom} onOpen={onOpenFood} />
        </View>
      ) : null}
    </>
  );
}

/** Saved meals, each with what is in it. */
export function SavedMeals({ meals, onOpen }: { meals: readonly MealTemplate[]; onOpen: (t: MealTemplate) => void }) {
  const { colors } = useTheme();
  return (
    <Surface padded={false}>
      {meals.map((t, i) => {
        const kcal = formatKcal(t.items.reduce((s, it) => s + it.calories, 0));
        const protein = `${Math.round(t.items.reduce((s, it) => s + it.proteinG, 0))} g protein`;
        const foods = t.items.map((it) => it.name).join(', ');
        return (
          <PressableScale
            key={t.id}
            accessibilityRole="button"
            accessibilityLabel={`${t.name}${t.isFavorite ? ', favorite' : ''}, ${kcal}, ${protein}, ${foods}`}
            onPress={() => onOpen(t)}
            style={[styles.meal, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
            <IconBadge
              icon={t.isFavorite ? 'star' : 'silverware-fork-knife'}
              tone={t.isFavorite ? 'gold' : 'neutral'}
            />
            <View style={styles.text}>
              <AppText variant="bodyStrong">{t.name}</AppText>
              <AppText variant="bodySecondary" numberOfLines={2}>
                {foods}
              </AppText>
              <AppText variant="caption" color="text" numeric>
                {kcal} · {protein}
              </AppText>
            </View>
            <Icon name="chevron-right" size={18} color="textTertiary" />
          </PressableScale>
        );
      })}
    </Surface>
  );
}

const styles = StyleSheet.create({
  results: { gap: Space.sm },
  meal: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg },
  text: { flex: 1, gap: 2 },
});
