import { toLocalDate, type FoodLogItem, type Goal, type MealSummary } from '@thrumwell/db';
import type { DayKind, Macros } from '@thrumwell/nutrition-core';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AnimatedNumber, AppText, Icon, ListRow, Surface, type IconName } from '@/components/ui';
import { UNKNOWN_TARGET } from '@/features/goals/day-targets';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

import { MacroBars, MealBadge } from './components';
import { formatGrams, formatKcal, formatQuantity, MEAL_LABELS } from './format';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// ───────────────────────────── day totals ─────────────────────────────

/** Calories eaten against the day's target, and the macros. */
export function DayTotals({
  totals,
  goal,
  dayKind = null,
  unknownTarget = false,
}: {
  totals: Macros;
  goal: Goal | null | undefined;
  dayKind?: DayKind | null;
  /** The day is from before targets were recorded. */
  unknownTarget?: boolean;
}) {
  const eaten = Math.round(totals.calories);
  const target = goal?.calorieTarget ?? 0;
  const over = target > 0 && eaten > target;
  return (
    <Surface style={styles.totals}>
      <View>
        <AppText variant="label">Eaten</AppText>
        <View style={styles.eaten}>
          <View
            style={styles.baseline}
            accessible
            accessibilityLabel={target > 0 ? `Eaten ${eaten} of ${target} kilocalories` : `Eaten ${eaten} kilocalories`}>
            <AnimatedNumber variant="display" value={eaten} format={fmt} />
            <AppText variant="bodySecondary" numeric>
              {target > 0 ? `of ${fmt(target)} kcal` : 'kcal'}
            </AppText>
          </View>
          {target > 0 ? (
            <AppText variant="label" color={over ? 'warning' : 'text'} numeric>
              {over ? `${fmt(eaten - target)} kcal over` : `${fmt(target - eaten)} kcal left`}
            </AppText>
          ) : null}
        </View>
        {dayKind && target > 0 ? (
          <AppText variant="bodySecondary">{dayKind === 'workout' ? 'Workout day target' : 'Rest day target'}</AppText>
        ) : unknownTarget ? (
          <AppText variant="bodySecondary">{UNKNOWN_TARGET}</AppText>
        ) : null}
      </View>
      <MacroBars totals={totals} goal={goal} />
    </Surface>
  );
}

// ───────────────────────────── meal card ─────────────────────────────

/** The meal's own photo when one was logged and still exists, else its icon. */
export function MealPicture({
  meal,
  size = PICTURE,
  emptySize = BADGE,
}: {
  meal: MealSummary;
  size?: number;
  emptySize?: number;
}) {
  const uri = meal.logs.map((l) => l.thumbPath ?? l.photoPath).find((p) => !!p) ?? null;
  const [failed, setFailed] = useState<string | null>(null);
  if (!uri || failed === uri) return <MealBadge mealType={meal.mealType} size={meal.logs.length > 0 ? size : emptySize} />;
  return (
    <Image
      source={{ uri }}
      style={[styles.picture, { width: size, height: size }]}
      contentFit="cover"
      accessibilityLabel={`Photo of ${MEAL_LABELS[meal.mealType].toLowerCase()}`}
      onError={() => setFailed(uri)}
    />
  );
}

/** When the meal was logged. Entries added on a later day carry a placeholder time, so they show none. */
export function mealTime(meal: MealSummary): string | null {
  const log = meal.logs.find((l) => toLocalDate(l.createdAt) === l.localDate);
  return log ? new Date(log.eatenAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : null;
}

export function MealCard({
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
  onSaveAsMeal: () => void;
}) {
  const { colors } = useTheme();
  const weight = useFoodUnit();
  const label = MEAL_LABELS[meal.mealType];
  const lower = label.toLowerCase();
  const items = meal.logs.flatMap((l) => l.items);
  const time = mealTime(meal);
  const { proteinG, carbsG, fatG } = meal.totals;
  const hasPhoto = meal.logs.some((l) => l.thumbPath ?? l.photoPath);
  const logged = items.length > 0;

  const head = (
    <View style={styles.mealHead}>
      {hasPhoto ? <MealPicture meal={meal} /> : null}
      <View style={styles.flex}>
        <AppText variant="h2" accessibilityRole="header">
          {label}
        </AppText>
        <AppText variant="bodySecondary" numeric>
          {logged ? [formatKcal(meal.totals.calories), time].filter(Boolean).join(' · ') : 'Nothing logged yet'}
        </AppText>
        {logged ? (
          <AppText
            variant="caption"
            numeric
            accessibilityLabel={`Protein ${Math.round(proteinG)}, carbs ${Math.round(carbsG)}, fat ${Math.round(fatG)} grams`}>
            P {Math.round(proteinG)} · C {Math.round(carbsG)} · F {Math.round(fatG)}
          </AppText>
        ) : null}
      </View>
      <Pill label="Add" icon="plus" onPress={onAdd} accessibilityLabel={`Add food to ${lower}`} />
    </View>
  );

  if (!logged) return <Surface>{head}</Surface>;

  return (
    <Surface padded={false}>
      <View style={styles.mealHeadPad}>{head}</View>
      {meal.logs.some((l) => l.source === 'ai' && l.photoPath) ? (
        <View style={[styles.photoNote, { backgroundColor: colors.accentMuted }]}>
          <Icon name="creation" size={16} color="accent" />
          <AppText variant="caption" color="text" style={styles.flex}>
            Estimated from your photo. Tap a food to adjust it.
          </AppText>
        </View>
      ) : null}
      <View>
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
      </View>
      <View style={styles.mealActions}>
        <Pill
          label="Save as meal"
          icon="bookmark-plus-outline"
          quiet
          onPress={onSaveAsMeal}
          accessibilityLabel={`Save ${lower} as a meal`}
        />
        {onCopyToToday ? (
          <Pill
            label="Copy to today"
            icon="content-copy"
            quiet
            onPress={onCopyToToday}
            accessibilityLabel={`Copy ${lower} to today`}
          />
        ) : null}
      </View>
    </Surface>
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
  icon: IconName;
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
      hitSlop={4}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: quiet ? 'transparent' : colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Icon name={icon} size={18} color={quiet ? 'textSecondary' : 'accent'} />
      <AppText variant="label" color={quiet ? 'textSecondary' : 'accent'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const PICTURE = 72;
const BADGE = 44;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', gap: Space.sm },
  totals: { gap: Space.xl },
  // Wraps with large text, so neither figure is cut.
  eaten: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: Space.md },
  picture: { width: PICTURE, height: PICTURE, borderRadius: Radius.md },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  mealHeadPad: { padding: Space.lg, paddingBottom: Space.sm },
  photoNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    marginHorizontal: Space.lg,
    marginBottom: Space.lg,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.md,
  },
  mealActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.xs,
    paddingHorizontal: Space.xs,
    paddingBottom: Space.sm,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: 44,
    paddingHorizontal: Space.md,
    borderRadius: Radius.pill,
  },
});
