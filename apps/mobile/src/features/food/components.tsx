import type { FoodRecord, MealType, Verification } from '@thrumwell/db';
import type { Macros } from '@thrumwell/nutrition-core';
import { StyleSheet, View } from 'react-native';

import { AppText, BentoGrid, Icon, ListRow, Surface, Tag, type IconName } from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken, type Tone } from '@/theme/tokens';

import { formatGrams, formatKcal, servingOf, VERIFICATION_LABELS } from './format';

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
  const s = servingOf(food, weight);
  return <ListRow title={food.name} subtitle={s.label} value={formatKcal(s.kcal)} onPress={onPress} last={last} />;
}

// ───────────────────────────── nutrition ─────────────────────────────

const NUTRIENTS: { key: keyof Macros; label: string; color: ColorToken; unit: string }[] = [
  { key: 'proteinG', label: 'Protein', color: 'protein', unit: 'g' },
  { key: 'carbsG', label: 'Carbs', color: 'carbs', unit: 'g' },
  { key: 'fatG', label: 'Fat', color: 'fat', unit: 'g' },
  { key: 'fiberG', label: 'Fiber', color: 'fiber', unit: 'g' },
];

/** Big calorie figure and the four macros of a portion. */
export function NutritionSummary({ macros, grams }: { macros: Macros; grams?: number }) {
  const weight = useFoodUnit();
  return (
    <Surface style={styles.nutrition}>
      <View style={styles.calValue} accessible accessibilityLabel={`${Math.round(macros.calories)} kilocalories`}>
        <AppText variant="display" numeric>
          {Math.round(macros.calories)}
        </AppText>
        <AppText variant="bodySecondary">kcal{grams != null ? ` · ${formatGrams(grams, weight)}` : ''}</AppText>
      </View>
      <BentoGrid columns={4}>
        {NUTRIENTS.map((n) => {
          const amount = Math.round(macros[n.key] * 10) / 10;
          return (
            <View key={n.key} accessible accessibilityLabel={`${n.label} ${amount} grams`} style={styles.nutrient}>
              <AppText variant="caption" color={n.color}>
                {n.label}
              </AppText>
              <AppText variant="h2" numeric>
                {amount}
                <AppText variant="caption"> {n.unit}</AppText>
              </AppText>
            </View>
          );
        })}
      </BentoGrid>
    </Surface>
  );
}

const VERIFICATION: Record<Verification, { tone: Tone; icon: IconName }> = {
  verified: { tone: 'accent', icon: 'check-decagram' },
  estimated: { tone: 'warning', icon: 'information-outline' },
  user: { tone: 'neutral', icon: 'account-edit-outline' },
};

export function VerificationBadge({ verification }: { verification: Verification }) {
  return <Tag label={VERIFICATION_LABELS[verification]} {...VERIFICATION[verification]} />;
}

const styles = StyleSheet.create({
  calValue: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  mealBadge: { borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  nutrition: { gap: Space.lg },
  nutrient: { gap: 2 },
});
