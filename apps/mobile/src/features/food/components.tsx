import type { Goal, MealType, Verification } from '@thrumwell/db';
import type { Macros } from '@thrumwell/nutrition-core';
import { StyleSheet, View } from 'react-native';

import { AppText, BentoGrid, Icon, PressableScale, ProgressBar, Surface, Tag, type IconName } from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Border, FontFamily, Radius, Space, TouchTarget, type ColorToken, type Tone } from '@/theme/tokens';

import { formatGrams, VERIFICATION_LABELS } from './format';

/**
 * Meals are told apart by icon, not colour: the category hues (amber, lavender,
 * gold…) already mean calories, protein and milestones on the same screens.
 */
export const MEAL_ICONS: Record<MealType, IconName> = {
  breakfast: 'weather-sunset-up',
  lunch: 'weather-sunny',
  dinner: 'weather-night',
  snack: 'food-apple-outline',
};

export function MealBadge({ mealType, size = 34 }: { mealType: MealType; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.mealBadge, { width: size, height: size, backgroundColor: colors.surfaceMuted }]}>
      <Icon name={MEAL_ICONS[mealType]} size={Math.round(size / 2)} color="accent" />
    </View>
  );
}

// ───────────────────────────── nutrition ─────────────────────────────

const NUTRIENTS: { key: keyof Macros; label: string; color: ColorToken; unit: string }[] = [
  { key: 'proteinG', label: 'Protein', color: 'protein', unit: 'g' },
  { key: 'carbsG', label: 'Carbs', color: 'carbs', unit: 'g' },
  { key: 'fatG', label: 'Fat', color: 'fat', unit: 'g' },
  { key: 'fiberG', label: 'Fiber', color: 'fiber', unit: 'g' },
];

function MacroColumn({
  label,
  value,
  target = 0,
  color,
  atLeast,
}: {
  label: string;
  value: number;
  /** Left out, or 0, when there is none. */
  target?: number;
  color: ColorToken;
  /** A target to reach rather than stay under, so passing it is not a warning. */
  atLeast?: boolean;
}) {
  const { colors } = useTheme();
  const v = Math.round(value);
  const over = !atLeast && target > 0 && v > target;
  return (
    <View
      style={styles.macro}
      accessible
      accessibilityLabel={target > 0 ? `${label} ${v} of ${target} g${over ? ', over target' : ''}` : `${label} ${v} g`}>
      <View style={styles.macroLabel}>
        <View style={[styles.dot, { backgroundColor: colors[color] }]} />
        <AppText variant="label" color="text" numberOfLines={1} style={styles.shrink}>
          {label}
        </AppText>
      </View>
      {target > 0 ? <ProgressBar value={v} target={target} color={color} height={6} /> : null}
      <AppText variant="bodySecondary" numeric numberOfLines={1} adjustsFontSizeToFit>
        <AppText variant="bodySecondary" color={over ? 'warning' : 'text'} numeric style={styles.strong}>
          {v}
        </AppText>
        {target > 0 ? `/${target} g` : ' g'}
      </AppText>
    </View>
  );
}

/** A day's four macros side by side, each against its own target. */
export function MacroBars({ totals, goal }: { totals: Macros; goal: Goal | null | undefined }) {
  return (
    <BentoGrid columns={4}>
      <MacroColumn label="Protein" value={totals.proteinG} target={goal?.proteinTargetG} color="protein" atLeast />
      <MacroColumn label="Carbs" value={totals.carbsG} target={goal?.carbsTargetG} color="carbs" />
      <MacroColumn label="Fat" value={totals.fatG} target={goal?.fatTargetG} color="fat" />
      <MacroColumn label="Fiber" value={totals.fiberG} target={goal?.fiberTargetG} color="fiber" atLeast />
    </BentoGrid>
  );
}

// ───────────────────────────── ways to log ─────────────────────────────

export interface LogAction {
  label: string;
  /** Spoken name, when the label needs the heading above it to make sense. */
  spoken?: string;
  icon: IconName;
  onPress: () => void;
}

/** Ways to log, each named under its tile. The first is the main one and is tinted. */
export function LogTiles({ actions }: { actions: LogAction[] }) {
  const { colors } = useTheme();
  return (
    <BentoGrid columns={actions.length > 4 ? 5 : actions.length > 3 ? 4 : 3}>
      {actions.map((a, i) => (
        <PressableScale
          key={a.label}
          accessibilityRole="button"
          accessibilityLabel={a.spoken ?? a.label}
          onPress={a.onPress}
          style={styles.action}>
          <View
            style={[
              styles.actionTile,
              i === 0
                ? { backgroundColor: colors.accentMuted, borderColor: colors.accentMuted }
                : { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <Icon name={a.icon} size={24} color="accent" />
          </View>
          <AppText variant="label" color="text" align="center" numberOfLines={1}>
            {a.label}
          </AppText>
        </PressableScale>
      ))}
    </BentoGrid>
  );
}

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
  macro: { gap: Space.sm },
  macroLabel: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  dot: { width: 8, height: 8, borderRadius: Radius.pill },
  shrink: { flexShrink: 1 },
  strong: { fontFamily: FontFamily.semiBold },
  action: { gap: Space.sm },
  actionTile: {
    height: TouchTarget,
    borderRadius: Radius.md,
    borderWidth: Border.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calValue: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  mealBadge: { borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center' },
  nutrition: { gap: Space.lg },
  nutrient: { gap: 2 },
});
