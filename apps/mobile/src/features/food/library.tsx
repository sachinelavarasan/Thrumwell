import type { FoodRecord, MealTemplate, ProductRecord } from '@thrumwell/db';
import { StyleSheet, View } from 'react-native';

import { AppText, EmptyState, Icon, IconBadge, IconButton, ListRow, PressableScale, SectionHeader, Shelf, Surface, Tile } from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Space } from '@/theme/tokens';

import { FoodRow } from './components';
import { formatKcal, formatQuantity, servingOf } from './format';
import { useFavoriteProducts, useRecentProducts } from './product-queries';
import { useCustomFoods, useFavoriteFoods, useFoodSearch, useRecentFoods } from './queries';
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

/** What the user can log from: search results, their foods and their saved meals. Shared by the Food tab and Add food. */

export function FoodList({
  foods,
  onOpen,
  picker,
}: {
  foods: readonly FoodRecord[];
  onOpen: (f: FoodRecord) => void;
  picker?: Picker;
}) {
  return (
    <Surface padded={false}>
      {foods.map((f, i) => {
        const row = { onPress: () => onOpen(f), last: i === foods.length - 1 };
        return picker ? (
          <PickRow key={f.id} pick={picker.food(f)} picker={picker} {...row} />
        ) : (
          <FoodRow key={f.id} food={f} {...row} />
        );
      })}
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

/** Favorites, recent foods, scanned products and the user's own foods. Sections with nothing in them are left out. */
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
  picker?: Picker;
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
          {picker ? (
            <FoodList foods={favorites} onOpen={onOpenFood} picker={picker} />
          ) : (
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
          )}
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
            {products.map((p, i) => {
              if (picker) {
                return (
                  <PickRow
                    key={p.id}
                    pick={picker.product(p)}
                    subtitle={p.brand ?? undefined}
                    picker={picker}
                    onPress={() => onOpenProduct(p)}
                    last={i === products.length - 1}
                  />
                );
              }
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
  pickRow: { flexDirection: 'row', alignItems: 'center', paddingRight: Space.sm },
  pickText: { flex: 1 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.lg },
  text: { flex: 1, gap: 2 },
});
