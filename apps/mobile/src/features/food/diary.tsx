import { toLocalDate, type FoodLogItem, type Goal, type MealSummary, type MealType } from '@thrumwell/db';
import type { DayKind, Macros } from '@thrumwell/nutrition-core';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AnimatedNumber,
  AppText,
  BentoGrid,
  GrowBar,
  Icon,
  ListRow,
  PressableScale,
  ProgressBar,
  Surface,
  type IconName,
} from '@/components/ui';
import { UNKNOWN_TARGET } from '@/features/goals/day-targets';
import { useFoodUnit } from '@/features/settings/use-settings';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space, type ColorToken } from '@/theme/tokens';

import { MealBadge } from './components';
import { formatGrams, formatKcal, formatQuantity, MEAL_LABELS } from './format';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// ───────────────────────────── day totals ─────────────────────────────

/** Fades from one meal to the next so segments stay apart without giving meals their own colours. */
const MEAL_SHADE: Record<MealType, number> = { breakfast: 1, lunch: 0.8, dinner: 0.6, snack: 0.45 };

/** Calories eaten against the day's target, split by meal, with what is left of each macro. */
export function DayTotals({
  totals,
  meals,
  goal,
  dayKind = null,
  unknownTarget = false,
}: {
  totals: Macros;
  meals: readonly MealSummary[];
  goal: Goal | null | undefined;
  dayKind?: DayKind | null;
  /** The day is from before targets were recorded. */
  unknownTarget?: boolean;
}) {
  const { colors } = useTheme();
  const eaten = Math.round(totals.calories);
  const target = goal?.calorieTarget ?? 0;
  const over = target > 0 && eaten > target;
  const scale = Math.max(target, eaten, 1);
  const logged = meals.filter((m) => m.totals.calories > 0);
  return (
    <Surface hero style={styles.totals}>
      <View>
        <AppText variant="label" color={over ? 'warning' : 'textSecondary'}>
          Eaten
        </AppText>
        <View
          style={styles.baseline}
          accessible
          accessibilityLabel={target > 0 ? `Eaten ${eaten} of ${target} kilocalories` : `Eaten ${eaten} kilocalories`}>
          <AnimatedNumber variant="hero" color={over ? 'warning' : 'text'} value={eaten} format={fmt} />
          <AppText variant="body" color="textSecondary" numeric style={styles.flex}>
            {target > 0 ? `of ${fmt(target)} kcal` : 'kcal eaten'}
          </AppText>
        </View>
        {target > 0 ? (
          <AppText variant="bodySecondary" color={over ? 'warning' : 'textSecondary'} numeric>
            {over ? `${fmt(eaten - target)} kcal over` : `${fmt(target - eaten)} kcal left`}
            {dayKind ? ` · ${dayKind === 'workout' ? 'workout' : 'rest'} day target` : ''}
          </AppText>
        ) : unknownTarget ? (
          <AppText variant="bodySecondary">{UNKNOWN_TARGET}</AppText>
        ) : null}
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={
          logged.length > 0
            ? `Calories by meal: ${logged.map((m) => `${MEAL_LABELS[m.mealType]} ${Math.round(m.totals.calories)}`).join(', ')}`
            : 'No calories logged'
        }
        style={[styles.bar, { backgroundColor: colors.surfaceMuted }]}>
        {logged.map((m) => (
          <GrowBar
            key={m.mealType}
            axis="width"
            size={m.totals.calories / scale}
            style={{ backgroundColor: over ? colors.warning : colors.calories, opacity: MEAL_SHADE[m.mealType] }}
          />
        ))}
      </View>
      <BentoGrid columns={4}>
        <MacroLeft label="Protein" value={totals.proteinG} target={goal?.proteinTargetG} color="protein" atLeast />
        <MacroLeft label="Carbs" value={totals.carbsG} target={goal?.carbsTargetG} color="carbs" />
        <MacroLeft label="Fat" value={totals.fatG} target={goal?.fatTargetG} color="fat" />
        <MacroLeft label="Fiber" value={totals.fiberG} target={goal?.fiberTargetG} color="fiber" atLeast />
      </BentoGrid>
    </Surface>
  );
}

function MacroLeft({
  label,
  value,
  target,
  color,
  atLeast,
}: {
  label: string;
  value: number;
  target: number | undefined;
  color: ColorToken;
  /** A target to reach rather than stay under, so passing it is not a warning. */
  atLeast?: boolean;
}) {
  const v = Math.round(value);
  const left = target === undefined ? null : target - v;
  const note = left === null ? null : atLeast && left <= 0 ? 'Reached' : left >= 0 ? `${left} g left` : `${-left} g over`;
  return (
    <View style={styles.macro} accessible accessibilityLabel={`${label} ${v} g${note ? `, ${note}` : ''}`}>
      <AppText variant="caption" color={color} numberOfLines={1}>
        {label}
      </AppText>
      <AnimatedNumber variant="h2" value={v} format={(n) => `${Math.round(n)} g`} />
      {target ? <ProgressBar value={v} target={target} color={color} height={6} /> : null}
      {note ? (
        <AppText variant="caption" color={left! < 0 && !atLeast ? 'warning' : 'textSecondary'} numeric numberOfLines={1}>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

// ───────────────────────────── ways to log ─────────────────────────────

/** The three ways to log food. Scanning is the main one and is aimed at the next meal when there is one. */
export function LogActions({
  mealType,
  onScan,
  onBarcode,
  onSearch,
}: {
  mealType: MealType | null;
  onScan: () => void;
  onBarcode: () => void;
  onSearch: () => void;
}) {
  const { colors, card } = useTheme();
  const title = mealType ? `Scan ${MEAL_LABELS[mealType].toLowerCase()}` : 'Scan a meal';
  return (
    <View style={styles.log}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint="Takes a photo and estimates its nutrition"
        onPress={onScan}
        outerStyle={styles.flex}
        style={[styles.scan, { backgroundColor: colors.accent }]}>
        <Icon name="camera-outline" color="onAccent" />
        <AppText variant="bodyStrong" color="onAccent" style={styles.shrink}>
          {title}
        </AppText>
      </PressableScale>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Scan a barcode"
        onPress={onBarcode}
        style={[styles.round, card, { backgroundColor: colors.surface }]}>
        <Icon name="barcode-scan" color="accent" />
      </PressableScale>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Search foods"
        onPress={onSearch}
        style={[styles.round, card, { backgroundColor: colors.surface }]}>
        <Icon name="magnify" color="accent" />
      </PressableScale>
    </View>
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
  const add = <Pill label="Add" icon="plus" onPress={onAdd} accessibilityLabel={`Add food to ${lower}`} />;
  const hasPhoto = meal.logs.some((l) => l.thumbPath ?? l.photoPath);

  if (items.length === 0) {
    return (
      <Surface style={styles.mealHead}>
        <MealPicture meal={meal} />
        <View style={styles.flex}>
          <AppText variant="h3" accessibilityRole="header">
            {label}
          </AppText>
          <AppText variant="caption" color="textTertiary">
            Nothing logged yet
          </AppText>
        </View>
        {add}
      </Surface>
    );
  }

  return (
    <Surface padded={false}>
      <View style={[styles.mealHead, styles.mealHeadPad]}>
        <MealPicture meal={meal} size={hasPhoto ? PICTURE : BADGE} />
        <View style={styles.flex}>
          <View style={styles.baseline}>
            <AppText variant="h3" accessibilityRole="header">
              {label}
            </AppText>
            {time ? (
              <AppText variant="caption" numeric>
                {time}
              </AppText>
            ) : null}
          </View>
          <AppText
            variant="caption"
            numeric
            accessibilityLabel={`Protein ${Math.round(proteinG)}, carbs ${Math.round(carbsG)}, fat ${Math.round(fatG)} grams`}>
            P {Math.round(proteinG)} · C {Math.round(carbsG)} · F {Math.round(fatG)}
          </AppText>
        </View>
        <AppText variant="metric" numeric>
          {fmt(meal.totals.calories)}
          <AppText variant="caption"> kcal</AppText>
        </AppText>
      </View>
      {meal.logs.some((l) => l.source === 'ai' && l.photoPath) ? (
        <View style={[styles.photoNote, { backgroundColor: colors.accentMuted }]}>
          <Icon name="creation" size={16} color="accent" />
          <AppText variant="caption" color="text" style={styles.flex}>
            Estimated from your photo. Tap a food to adjust it.
          </AppText>
        </View>
      ) : null}
      <View style={[styles.items, { borderTopColor: colors.border }]}>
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
      <View style={[styles.mealActions, { borderTopColor: colors.border }]}>
        {add}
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
        { backgroundColor: quiet ? 'transparent' : colors.accentMuted, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Icon name={icon} size={16} color={quiet ? 'textSecondary' : 'accent'} />
      <AppText variant="caption" color={quiet ? 'textSecondary' : 'accent'}>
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
  totals: { gap: Space.lg },
  bar: { flexDirection: 'row', gap: 2, height: 12, borderRadius: Radius.pill, overflow: 'hidden' },
  macro: { gap: Space.xs },
  shrink: { flexShrink: 1 },
  log: { flexDirection: 'row', gap: Space.sm },
  scan: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
    minHeight: 56,
    paddingHorizontal: Space.lg,
    borderRadius: Radius.pill,
  },
  round: { width: 56, height: 56, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  picture: { width: PICTURE, height: PICTURE, borderRadius: Radius.md },
  mealHead: { flexDirection: 'row', alignItems: 'center', gap: Space.md },
  mealHeadPad: { padding: Space.lg },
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
  items: { borderTopWidth: StyleSheet.hairlineWidth },
  mealActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: 40,
    paddingHorizontal: Space.md,
    borderRadius: Radius.pill,
  },
});
