import type { FoodLogItem, FoodRecord, Goal, MealSummary, MealType, Verification } from '@thrumwell/db';
import type { Macros } from '@thrumwell/nutrition-core';
import { Pressable, StyleSheet, View } from 'react-native';

import { HorizontalBarList, StackedMacroBar } from '@/components/charts/charts';
import { AppText, Icon, ListRow, MacroProgress, ProgressBar, Surface, type IconName } from '@/components/ui';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken } from '@/theme/tokens';

import { formatGrams, formatKcal, formatQuantity, MEAL_LABELS, VERIFICATION_LABELS } from './format';

// ───────────────────────────── day totals ─────────────────────────────

export function DayTotals({ totals, goal }: { totals: Macros; goal: Goal | null | undefined }) {
  const eaten = Math.round(totals.calories);
  const target = goal?.calorieTarget ?? 0;
  const left = target - eaten;
  return (
    <View style={styles.totals}>
      <View style={styles.calRow}>
        {target > 0 ? (
          <View style={styles.flex}>
            <AppText variant="hero" numeric color={left >= 0 ? 'text' : 'warning'}>
              {Math.abs(left).toLocaleString('en-US')}
            </AppText>
            <AppText variant="bodySecondary">{left >= 0 ? 'kcal left today' : 'kcal over target'}</AppText>
          </View>
        ) : null}
        <View
          style={target > 0 ? styles.left : styles.flex}
          accessible
          accessibilityLabel={`Eaten ${eaten} of ${target} kilocalories`}>
          <AppText variant="caption">Eaten</AppText>
          <View style={styles.calValue}>
            <AppText variant="h2" numeric>
              {eaten.toLocaleString('en-US')}
            </AppText>
            <AppText variant="caption" numeric>
              {target > 0 ? `/ ${target.toLocaleString('en-US')}` : 'kcal'}
            </AppText>
          </View>
        </View>
      </View>
      {target > 0 ? (
        <ProgressBar
          value={eaten}
          target={target}
          color={left >= 0 ? 'calories' : 'warning'}
          height={6}
          accessibilityLabel="Calories"
        />
      ) : null}
      <View style={styles.split}>
        <AppText variant="label">Calories by macro</AppText>
        <StackedMacroBar
          segments={[
            { label: 'Protein', grams: totals.proteinG, color: 'protein', kcalPerGram: 4 },
            { label: 'Carbs', grams: totals.carbsG, color: 'carbs', kcalPerGram: 4 },
            { label: 'Fat', grams: totals.fatG, color: 'fat', kcalPerGram: 9 },
          ]}
          extras={[{ label: 'Fiber', grams: totals.fiberG, color: 'fiber' }]}
          accessibilityLabel={`Calories by macro: protein ${Math.round(totals.proteinG)}g, carbs ${Math.round(totals.carbsG)}g, fat ${Math.round(totals.fatG)}g; fiber ${Math.round(totals.fiberG)}g`}
        />
      </View>
      {goal ? <MacroGrid totals={totals} goal={goal} /> : null}
    </View>
  );
}

/** Protein, carbs, fat and fiber bars against the goal, two per row. */
export function MacroGrid({ totals, goal }: { totals: Macros; goal: Goal }) {
  return (
    <View style={styles.macroGrid}>
      <View style={styles.macroRow}>
        <MacroProgress label="Protein" value={totals.proteinG} target={goal.proteinTargetG} unit="g" color="protein" />
        <MacroProgress label="Carbs" value={totals.carbsG} target={goal.carbsTargetG} unit="g" color="carbs" />
      </View>
      <View style={styles.macroRow}>
        <MacroProgress label="Fat" value={totals.fatG} target={goal.fatTargetG} unit="g" color="fat" />
        <MacroProgress label="Fiber" value={totals.fiberG} target={goal.fiberTargetG} unit="g" color="fiber" />
      </View>
    </View>
  );
}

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

/** Daily calorie-consumption timeline across meals, in day order. */
export function MealCalorieTimeline({ meals }: { meals: readonly MealSummary[] }) {
  const total = meals.reduce((sum, m) => sum + m.totals.calories, 0);
  if (total <= 0) return null;
  return (
    <Surface style={styles.timeline}>
      <View style={styles.timelineHead}>
        <AppText variant="label">Calorie timeline</AppText>
        <AppText variant="caption" color="textTertiary" numeric>
          {Math.round(total).toLocaleString('en-US')} kcal total
        </AppText>
      </View>
      <HorizontalBarList
        items={meals.map((m) => ({
          key: m.mealType,
          label: MEAL_LABELS[m.mealType],
          value: m.totals.calories,
          valueLabel: `${Math.round(m.totals.calories)}`,
          color: 'calories',
          icon: MEAL_ICONS[m.mealType],
        }))}
        accessibilityLabel={`Calories by meal: ${meals.map((m) => `${MEAL_LABELS[m.mealType]} ${Math.round(m.totals.calories)} kcal`).join(', ')}`}
      />
    </Surface>
  );
}

// ───────────────────────────── meal section ─────────────────────────────

export function MealSection({
  meal,
  onAdd,
  onPressItem,
  onCopyToToday,
  onSaveAsMeal,
}: {
  meal: MealSummary;
  onAdd: () => void;
  onPressItem: (item: FoodLogItem) => void;
  onCopyToToday?: () => void;
  onSaveAsMeal?: () => void;
}) {
  const weight = useFoodUnit();
  const label = MEAL_LABELS[meal.mealType];
  const items = meal.logs.flatMap((l) => l.items);
  return (
    <View style={styles.meal}>
      <View style={styles.mealHead}>
        <MealBadge mealType={meal.mealType} />
        <View style={styles.flex}>
          <AppText variant="h2" accessibilityRole="header">
            {label}
          </AppText>
          {items.length > 0 ? (
            <AppText variant="caption" numeric>
              {formatKcal(meal.totals.calories)} · P {Math.round(meal.totals.proteinG)} · C {Math.round(meal.totals.carbsG)} · F{' '}
              {Math.round(meal.totals.fatG)}
            </AppText>
          ) : (
            <AppText variant="caption" color="textTertiary">
              Nothing logged yet
            </AppText>
          )}
        </View>
        <Pill label="Add" icon="plus" onPress={onAdd} accessibilityLabel={`Add food to ${label.toLowerCase()}`} />
      </View>
      {items.length > 0 ? (
        <Surface padded={false}>
          {items.map((item, i) => (
            <ListRow
              key={item.id}
              title={item.name}
              subtitle={`${formatQuantity(item.quantity, item.unit)}${item.unit === weight ? '' : ` · ${formatGrams(item.grams, weight)}`}`}
              value={formatKcal(item.calories)}
              onPress={() => onPressItem(item)}
              last={i === items.length - 1}
            />
          ))}
        </Surface>
      ) : null}
      {items.length > 0 && (onCopyToToday || onSaveAsMeal) ? (
        <View style={styles.mealActions}>
          {onCopyToToday ? (
            <Pill
              label="Copy to today"
              icon="content-copy"
              quiet
              onPress={onCopyToToday}
              accessibilityLabel={`Copy ${label.toLowerCase()} to today`}
            />
          ) : null}
          {onSaveAsMeal ? (
            <Pill
              label="Save as meal"
              icon="bookmark-plus-outline"
              quiet
              onPress={onSaveAsMeal}
              accessibilityLabel={`Save ${label.toLowerCase()} as a meal`}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Pill({
  label,
  icon,
  onPress,
  accessibilityLabel,
  quiet,
}: {
  label: string;
  icon: 'plus' | 'content-copy' | 'bookmark-plus-outline';
  onPress: () => void;
  accessibilityLabel: string;
  /** Secondary actions: no fill, muted text. */
  quiet?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: quiet ? 'transparent' : colors.accentMuted, opacity: pressed ? 0.7 : 1 },
        quiet && styles.pillQuiet,
      ]}>
      <Icon name={icon} size={16} color={quiet ? 'textSecondary' : 'accent'} />
      <AppText variant="caption" color={quiet ? 'textSecondary' : 'accent'}>
        {label}
      </AppText>
    </Pressable>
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
  flex: { flex: 1 },
  totals: { gap: Space.lg },
  calRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: Space.md },
  calValue: { flexDirection: 'row', alignItems: 'baseline', gap: Space.xs },
  left: { alignItems: 'flex-end' },
  macroGrid: { gap: Space.xl, marginTop: Space.xs },
  macroRow: { flexDirection: 'row', gap: Space.xl },
  meal: { gap: Space.md },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  mealBadge: { borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  split: { gap: Space.sm },
  timeline: { gap: Space.md },
  timelineHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mealActions: { flexDirection: 'row', gap: Space.xs, flexWrap: 'wrap', marginTop: -Space.xs },
  pillQuiet: { paddingHorizontal: Space.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: 36,
    paddingHorizontal: Space.md,
    borderRadius: Radius.pill,
  },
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
