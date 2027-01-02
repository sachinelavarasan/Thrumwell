import { scaleLogItem, type MealTemplate, type MealType } from '@thrumwell/db';
import { sumMacros } from '@thrumwell/nutrition-core';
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
  IconButton,
  ListRow,
  LoadingState,
  SegmentedControl,
  Stepper,
  Surface,
  showToast,
} from '@/components/ui';
import { loggedToast } from '@/features/food/logged-toast';
import { NutritionSummary } from '@/features/food/components';
import {
  dateLabel, diaryOn,
  defaultMealFor,
  formatKcal,
  formatQuantity,
  isMealType,
  MEAL_LABELS,
  MEAL_OPTIONS,
  todayLocal,
} from '@/features/food/format';
import { useDeleteTemplate, useLogTemplate, useSetTemplateFavorite, useTemplate } from '@/features/food/queries';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

export default function TemplateScreen() {
  const { templateId, meal, date } = useLocalSearchParams<{ templateId: string; meal?: string; date?: string }>();
  const template = useTemplate(templateId);

  if (!template.data) {
    return (
      <ScreenContainer>
        <StackHeader title="Saved meal" />
        {template.isPending ? (
          <LoadingState />
        ) : (
          <EmptyState icon="food-off-outline" title="Saved meal not found" message="It may have been deleted." />
        )}
      </ScreenContainer>
    );
  }
  return (
    <TemplateDetail
      template={template.data}
      initialMeal={isMealType(meal) ? meal : (template.data.mealType ?? defaultMealFor(new Date().getHours()))}
      date={date ?? todayLocal()}
    />
  );
}

function TemplateDetail({ template, initialMeal, date }: { template: MealTemplate; initialMeal: MealType; date: string }) {
  const [servings, setServings] = useState(template.servings);
  const [meal, setMeal] = useState(initialMeal);
  const [confirming, setConfirming] = useState(false);
  const log = useLogTemplate();
  const favorite = useSetTemplateFavorite();
  const remove = useDeleteTemplate();

  const factor = servings / template.servings;
  const items = template.items.map((i) => scaleLogItem(i, factor));
  const totals = sumMacros(items);
  const grams = items.reduce((s, i) => s + i.grams, 0);

  return (
    <ScreenContainer>
      <StackHeader
        title={template.name}
        right={
          <IconButton
            icon={template.isFavorite ? 'star' : 'star-outline'}
            color={template.isFavorite ? 'gold' : 'text'}
            label={template.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            onPress={() => favorite.mutate({ id: template.id, favorite: !template.isFavorite })}
          />
        }
      />
      <View style={styles.section}>
        <AppText variant="label">Servings</AppText>
        <Stepper label="Servings" value={servings} onChange={setServings} step={0.5} min={0.5} max={10} />
      </View>
      <NutritionSummary macros={totals} grams={grams} />
      <Surface padded={false}>
        {items.map((it, i) => (
          <ListRow
            key={`${it.name}-${i}`}
            title={it.name}
            subtitle={formatQuantity(it.quantity, it.unit)}
            value={formatKcal(it.calories)}
            last={i === items.length - 1}
          />
        ))}
      </Surface>
      <View style={styles.section}>
        <AppText variant="label">Meal · {dateLabel(date)}</AppText>
        <SegmentedControl value={meal} options={MEAL_OPTIONS} onChange={setMeal} accessibilityLabel="Meal" />
      </View>
      {log.isError ? <ErrorToast title="Couldn't log this meal" message="Nothing was saved. Try again." /> : null}
      <Button
        label={`Log to ${MEAL_LABELS[meal].toLowerCase()}`}
        onPress={() =>
          log.mutate(
            { id: template.id, servings, mealType: meal, localDate: date },
            {
              onSuccess: () => {
                loggedToast(meal, date);
                router.dismissTo(diaryOn(date));
              },
            },
          )
        }
        loading={log.isPending}
        fullWidth
      />
      <Button label="Delete saved meal" variant="danger" icon="trash-can-outline" onPress={() => setConfirming(true)} fullWidth />
      <ConfirmationDialog
        visible={confirming}
        title="Delete this saved meal?"
        message="Meals you already logged stay in your diary."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          remove.mutate(template.id, {
            onSuccess: () => {
              showToast({ type: 'success', text1: 'Saved meal deleted' });
              goBackOr('/food');
            },
          });
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: { gap: Space.sm },
});
