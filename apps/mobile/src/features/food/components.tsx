import type { FoodRecord, MealType, Verification } from '@thrumwell/db';
import type { Macros } from '@thrumwell/nutrition-core';
import { StyleSheet, View } from 'react-native';

import { AppText, Icon, ListRow, Surface, type IconName } from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken } from '@/theme/tokens';

import { formatGrams, VERIFICATION_LABELS } from './format';

/**
 * Meals are told apart by icon, not colour: the category hues (amber, lavender,
 * gold…) already mean calories, protein and milestones on the same screens.
 */
export const MEAL_ICONS: Record<MealType, IconName> = {
  breakfast: 'weather-sunset-up',
  lunch: 'white-balance-sunny',
  dinner: 'weather-night',
  snack: 'food-apple-outline',
};

export function MealBadge({ mealType, size = 34 }: { mealType: MealType; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.mealBadge, { width: size, height: size, backgroundColor: colors.surfaceMuted }]}>
      <Icon name={MEAL_ICONS[mealType]} size={Math.round(size / 2)} color="textSecondary" />
    </View>
  );
}

// ───────────────────────────── food rows ─────────────────────────────

/** Search / list row: name, reference serving and its calories. */
export function FoodRow({ food, onPress, last }: { food: FoodRecord; onPress: () => void; last?: boolean }) {
  const weight = useFoodUnit();
  const perServing = Math.round((food.kcalPer100g * food.servingGrams) / 100);
  const serving =
    food.servingUnit === 'g'
      ? `per 100 g · ${Math.round(food.kcalPer100g)} kcal`
      : `1 ${food.servingUnit} (${formatGrams(food.servingGrams, weight)}) · ${perServing} kcal`;
  return <ListRow title={food.name} subtitle={serving} onPress={onPress} last={last} />;
}

// ───────────────────────────── nutrition ─────────────────────────────

const NUTRIENTS: { key: keyof Macros; label: string; color: ColorToken; unit: string }[] = [
  { key: 'proteinG', label: 'Protein', color: 'protein', unit: 'g' },
  { key: 'carbsG', label: 'Carbs', color: 'carbs', unit: 'g' },
  { key: 'fatG', label: 'Fat', color: 'fat', unit: 'g' },
  { key: 'fiberG', label: 'Fiber', color: 'fiber', unit: 'g' },
];

/** Big calorie figure + four macro tiles for a portion. */
export function NutritionSummary({ macros, grams }: { macros: Macros; grams?: number }) {
  const { colors } = useTheme();
  const weight = useFoodUnit();
  return (
    <Surface style={styles.nutrition}>
      <View style={styles.calValue} accessible accessibilityLabel={`${Math.round(macros.calories)} kilocalories`}>
        <AppText variant="display" numeric>
          {Math.round(macros.calories)}
        </AppText>
        <AppText variant="bodySecondary">kcal{grams != null ? ` · ${formatGrams(grams, weight)}` : ''}</AppText>
      </View>
      <View style={styles.tiles}>
        {NUTRIENTS.map((n) => (
          <View
            key={n.key}
            accessible
            accessibilityLabel={`${n.label} ${Math.round(macros[n.key] * 10) / 10} grams`}
            style={[styles.tile, { backgroundColor: colors.surfaceMuted }]}>
            <View style={[styles.dot, { backgroundColor: colors[n.color] }]} />
            <AppText variant="bodyStrong" numeric>
              {Math.round(macros[n.key] * 10) / 10} {n.unit}
            </AppText>
            <AppText variant="caption">{n.label}</AppText>
          </View>
        ))}
      </View>
    </Surface>
  );
}

const BADGE: Record<
  Verification,
  { bg: ColorToken; fg: ColorToken; icon: 'check-decagram' | 'information-outline' | 'account-edit-outline' }
> = {
  verified: { bg: 'accentMuted', fg: 'positive', icon: 'check-decagram' },
  estimated: { bg: 'warningMuted', fg: 'warning', icon: 'information-outline' },
  user: { bg: 'surfaceMuted', fg: 'textSecondary', icon: 'account-edit-outline' },
};

export function VerificationBadge({ verification }: { verification: Verification }) {
  const { colors } = useTheme();
  const b = BADGE[verification];
  return (
    <View style={[styles.badge, { backgroundColor: colors[b.bg] }]}>
      <Icon name={b.icon} size={14} color={b.fg} />
      <AppText variant="caption" color={b.fg}>
        {VERIFICATION_LABELS[verification]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  calValue: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  mealBadge: { borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  nutrition: { gap: Space.lg },
  tiles: { flexDirection: 'row', gap: Space.sm },
  tile: { flex: 1, borderRadius: Radius.md, padding: Space.md, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: Space.xs },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Space.xs,
    paddingHorizontal: Space.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
});
