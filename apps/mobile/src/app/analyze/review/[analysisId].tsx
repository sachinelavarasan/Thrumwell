import type { AiPhotoResponse } from '@thrumwell/shared';
import type { MealType } from '@thrumwell/db';
import { gramsPerUnit, type FoodWeightUnit } from '@thrumwell/nutrition-core';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  EmptyState,
  ErrorToast,
  Icon,
  IconButton,
  InputField,
  LoadingState,
  SegmentedControl,
  Surface,
} from '@/components/ui';
import { loggedToast } from '@/features/food/logged-toast';
import {
  draftFromAnalysis,
  isUncertain,
  manualItem,
  needsNutrition,
  nutritionOf,
  renameItem,
  switchSource,
  totalsOf,
  withAiEstimate,
  type ReviewItem,
} from '@/features/analyze/draft';
import { useAnalysis, useEstimateItem, useSaveAnalyzedMeal } from '@/features/analyze/queries';
import { NutritionSummary } from '@/features/food/components';
import {
  dateLabel, diaryOn,
  defaultMealFor,
  isMealType,
  MEAL_LABELS,
  MEAL_OPTIONS,
  parsePositive,
  todayLocal,
} from '@/features/food/format';
import { useRepositories } from '@/database/context';
import { useFoodUnit } from '@/features/settings/use-settings';
import { deletePhoto } from '@/lib/image';
import { isAiError } from '@/services/ai/gateway';
import { useIsOffline } from '@/services/network/connectivity';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const MAX_GRAMS = 3000;

export default function ReviewScreen() {
  const { analysisId, meal, date } = useLocalSearchParams<{ analysisId: string; meal?: string; date?: string }>();
  const analysis = useAnalysis(analysisId);

  if (analysis.isPending) {
    return (
      <ScreenContainer>
        <StackHeader title="Review meal" />
        <LoadingState />
      </ScreenContainer>
    );
  }
  if (!analysis.data?.response) {
    return (
      <ScreenContainer>
        <StackHeader title="Review meal" />
        <EmptyState
          icon="alert-circle-outline"
          title="Analysis not available"
          message="It may have been removed. Try scanning again."
        />
      </ScreenContainer>
    );
  }
  return (
    <ReviewEditor
      analysisId={analysisId}
      response={analysis.data.response}
      photoPath={analysis.data.row.photoPath}
      initialMeal={isMealType(meal) ? meal : defaultMealFor(new Date().getHours())}
      date={date ?? todayLocal()}
    />
  );
}

function ReviewEditor({
  analysisId,
  response,
  photoPath,
  initialMeal,
  date,
}: {
  analysisId: string;
  response: AiPhotoResponse;
  photoPath: string | null;
  initialMeal: MealType;
  date: string;
}) {
  const { foods } = useRepositories();
  const { colors } = useTheme();
  const { analysis } = response;
  // Amounts are typed in the user's food unit; items always hold grams.
  const weight = useFoodUnit();
  const amount = amountCodec(weight);
  const [items, setItems] = useState<ReviewItem[]>(() => draftFromAnalysis(analysis, foods));
  const [gramsText, setGramsText] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((i) => [i.key, amount.show(i.grams)])),
  );
  const [meal, setMeal] = useState(initialMeal);
  const [newName, setNewName] = useState('');
  const [newGrams, setNewGrams] = useState(() => amount.show(100));
  const [discarding, setDiscarding] = useState(false);
  const save = useSaveAnalyzedMeal();

  const update = (key: string, fn: (i: ReviewItem) => ReviewItem) =>
    setItems((all) => all.map((i) => (i.key === key ? fn(i) : i)));

  const setGrams = (key: string, text: string) => {
    setGramsText((t) => ({ ...t, [key]: text }));
    const g = amount.parse(text);
    if (g != null && g <= MAX_GRAMS) update(key, (i) => ({ ...i, grams: Math.round(g * 10) / 10 }));
  };
  const gramsError = (key: string) => {
    const g = amount.parse(gramsText[key] ?? '');
    return g == null
      ? `Enter ${amount.word.toLowerCase()}`
      : g > MAX_GRAMS
        ? `At most ${amount.show(MAX_GRAMS)} ${weight}`
        : undefined;
  };

  const addItem = () => {
    const g = amount.parse(newGrams);
    if (!newName.trim() || g == null || g > MAX_GRAMS) return;
    const item = manualItem(newName, Math.round(g * 10) / 10, foods);
    setItems((all) => [...all, item]);
    setGramsText((t) => ({ ...t, [item.key]: newGrams.trim() }));
    setNewName('');
    setNewGrams(amount.show(100));
  };

  const invalid = items.some((i) => gramsError(i.key));
  const missing = items.filter(needsNutrition);
  const uncertain = analysis.lowConfidence || items.some(isUncertain);
  const canSave = items.length > 0 && !invalid && missing.length === 0;

  const discard = () => {
    deletePhoto(photoPath);
    router.back();
  };

  if (analysis.noFoodDetected) {
    return (
      <ScreenContainer>
        <StackHeader title="Review meal" />
        <EmptyState
          icon="food-off-outline"
          title="No food found in this photo"
          message="Try a clearer photo taken from above, or log the food manually."
          actionLabel="Log manually"
          onAction={() => router.replace({ pathname: '/food/add', params: { meal, date } })}
        />
        <Button label="Try another photo" variant="secondary" onPress={discard} fullWidth />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <StackHeader title="Review meal" />
      {photoPath ? (
        <Image
          source={{ uri: photoPath }}
          style={[styles.photo, { backgroundColor: colors.surfaceMuted }]}
          contentFit="cover"
          accessibilityLabel="Meal photo"
        />
      ) : null}

      <View
        style={[styles.warning, { backgroundColor: uncertain ? colors.warningMuted : colors.surfaceMuted }]}
        accessibilityRole="alert">
        <Icon
          name={uncertain ? 'alert-outline' : 'information-outline'}
          color={uncertain ? 'warning' : 'textSecondary'}
          size={20}
        />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">{uncertain ? 'These estimates are uncertain' : 'AI estimates — please check'}</AppText>
          <AppText variant="bodySecondary" color="text">
            {uncertain
              ? 'The photo doesn’t show enough to estimate portions accurately. Check each food and its grams before saving.'
              : 'Check the food names and amounts. Nothing is saved until you tap Save.'}
          </AppText>
          {analysis.warnings.map((w) => (
            <AppText key={w} variant="caption" color="text">
              • {w}
            </AppText>
          ))}
        </View>
      </View>

      {items.map((item, index) => (
        <ItemCard
          key={item.key}
          index={index}
          item={item}
          gramsText={gramsText[item.key] ?? ''}
          gramsError={gramsError(item.key)}
          onName={(name) => update(item.key, (i) => ({ ...i, name }))}
          onNameDone={() => update(item.key, (i) => renameItem(i, i.name, foods))}
          onGrams={(t) => setGrams(item.key, t)}
          onUpdate={(fn) => update(item.key, fn)}
          onRemove={() => setItems((all) => all.filter((i) => i.key !== item.key))}
        />
      ))}

      <Surface style={styles.card}>
        <AppText variant="h3">Add a food</AppText>
        <View style={styles.row}>
          <View style={styles.grow}>
            <InputField label="New food" value={newName} onChangeText={setNewName} placeholder="e.g. Coconut chutney" />
          </View>
          <View style={styles.grams}>
            <InputField
              label={`New food ${amount.word.toLowerCase()}`}
              value={newGrams}
              onChangeText={setNewGrams}
              keyboardType="decimal-pad"
              suffix={weight}
            />
          </View>
        </View>
        <Button
          label="Add food"
          icon="plus"
          variant="secondary"
          onPress={addItem}
          disabled={!newName.trim() || amount.parse(newGrams) == null}
        />
      </Surface>

      <NutritionSummary macros={totalsOf(items)} grams={items.reduce((s, i) => s + i.grams, 0)} />

      <View style={styles.section}>
        <AppText variant="label">Meal · {dateLabel(date)}</AppText>
        <SegmentedControl value={meal} options={MEAL_OPTIONS} onChange={setMeal} accessibilityLabel="Meal" />
      </View>

      {missing.length > 0 ? (
        <AppText variant="bodySecondary" color="warning" accessibilityLiveRegion="polite">
          {missing.length === 1 ? `“${missing[0]!.name}” has` : `${missing.length} foods have`} no nutrition yet. Estimate or
          remove {missing.length === 1 ? 'it' : 'them'} to save.
        </AppText>
      ) : null}
      {save.isError ? <ErrorToast title="Couldn't save this meal" message="Nothing was saved. Try again." /> : null}
      <Button
        label={`Save to ${MEAL_LABELS[meal].toLowerCase()}`}
        onPress={() =>
          save.mutate(
            { analysisId, photoPath, items, mealType: meal, localDate: date },
            {
              onSuccess: () => {
                loggedToast(meal, date);
                router.dismissTo(diaryOn(date));
              },
            },
          )
        }
        disabled={!canSave}
        loading={save.isPending}
        fullWidth
      />
      <Button label="Discard" variant="ghost" onPress={() => setDiscarding(true)} />
      <ConfirmationDialog
        visible={discarding}
        title="Discard this analysis?"
        message="Nothing will be logged and the photo is deleted."
        confirmLabel="Discard"
        destructive
        onCancel={() => setDiscarding(false)}
        onConfirm={() => {
          setDiscarding(false);
          discard();
        }}
      />
    </ScreenContainer>
  );
}

/** Typed amount ↔ grams for the review fields, in the user's food unit. */
function amountCodec(unit: FoodWeightUnit) {
  const per = gramsPerUnit(unit, 1);
  return {
    word: unit === 'oz' ? 'Ounces' : 'Grams',
    show: (grams: number) => String(Math.round((grams / per) * 10) / 10),
    parse: (text: string) => {
      const n = parsePositive(text);
      return n == null ? null : n * per;
    },
  };
}

function ItemCard({
  index,
  item,
  gramsText,
  gramsError,
  onName,
  onNameDone,
  onGrams,
  onUpdate,
  onRemove,
}: {
  index: number;
  item: ReviewItem;
  gramsText: string;
  gramsError?: string;
  onName: (name: string) => void;
  onNameDone: () => void;
  onGrams: (text: string) => void;
  onUpdate: (fn: (i: ReviewItem) => ReviewItem) => void;
  onRemove: () => void;
}) {
  const offline = useIsOffline();
  const estimate = useEstimateItem();
  const weight = useFoodUnit();
  const amount = amountCodec(weight);
  const n = nutritionOf(item);
  const pct = item.confidence != null ? Math.round(item.confidence * 100) : null;
  const label = `food ${index + 1}`;

  const runEstimate = () =>
    estimate.mutate(
      { name: item.name, grams: item.grams },
      { onSuccess: (est) => onUpdate((i) => withAiEstimate(i, est, item.grams)) },
    );

  return (
    <Surface style={styles.card}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <InputField
            label={`Name of ${label}`}
            value={item.name}
            onChangeText={onName}
            onBlur={onNameDone}
            autoCapitalize="sentences"
          />
        </View>
        <View style={styles.grams}>
          <InputField
            label={`${amount.word} of ${label}`}
            value={gramsText}
            onChangeText={onGrams}
            keyboardType="decimal-pad"
            suffix={weight}
            error={gramsError}
          />
        </View>
      </View>
      {item.portion || item.description ? (
        <AppText variant="caption">{[item.portion, item.description].filter(Boolean).join(' · ')}</AppText>
      ) : null}

      {item.source === 'database' && item.food ? (
        <AppText variant="caption" color="text">
          Food list: {item.food.name}
        </AppText>
      ) : item.source === 'ai' ? (
        <AppText variant="caption" color={isUncertain(item) ? 'warning' : 'text'}>
          AI estimate{pct != null ? ` · ${pct}% confident` : ''}
          {isUncertain(item) ? ' · uncertain' : ''}
        </AppText>
      ) : (
        <AppText variant="caption" color="warning">
          No nutrition yet — not in the food list.
        </AppText>
      )}

      {needsNutrition(item) ? null : (
        <AppText variant="bodyStrong" numeric accessibilityLabel={`${item.name}: ${n.calories} kilocalories`}>
          {n.calories} kcal · P {n.proteinG} · C {n.carbsG} · F {n.fatG} g
        </AppText>
      )}

      <View style={styles.actions}>
        {item.source === 'database' && item.aiPer100g ? (
          <Button label="Use AI estimate" variant="ghost" onPress={() => onUpdate((i) => switchSource(i, 'ai'))} />
        ) : null}
        {item.source === 'ai' && item.food ? (
          <Button label="Use food list values" variant="ghost" onPress={() => onUpdate((i) => switchSource(i, 'database'))} />
        ) : null}
        {needsNutrition(item) ? (
          <Button
            label="Estimate with AI"
            icon="creation"
            variant="secondary"
            onPress={runEstimate}
            loading={estimate.isPending}
            disabled={offline || estimate.isPending}
          />
        ) : null}
        <View style={styles.flex} />
        <IconButton icon="trash-can-outline" label={`Remove ${item.name || label}`} color="negative" onPress={onRemove} />
      </View>
      {needsNutrition(item) && offline ? (
        <AppText variant="caption">
          Connect to the internet to estimate with AI, or remove this food and add it from Food search.
        </AppText>
      ) : null}
      {estimate.error && isAiError(estimate.error) ? (
        <AppText variant="caption" color="negative">
          {estimate.error.message}
        </AppText>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 16 / 9, borderRadius: Radius.lg },
  warning: { flexDirection: 'row', gap: Space.md, padding: Space.lg, borderRadius: Radius.lg },
  flex: { flex: 1 },
  card: { gap: Space.sm },
  row: { flexDirection: 'row', gap: Space.md },
  grow: { flex: 1 },
  grams: { width: 112 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Space.xs },
  section: { gap: Space.sm },
});
