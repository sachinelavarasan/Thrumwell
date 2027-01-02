import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, EmptyState, ErrorToast, InputField, ListRow, LoadingState, Surface, showToast } from '@/components/ui';
import { formatKcal, formatQuantity, isMealType, MEAL_LABELS, todayLocal } from '@/features/food/format';
import { useDay, useSaveMealAsTemplate } from '@/features/food/queries';
import { goBackOr } from '@/lib/navigation';

/** Save one day's meal as a reusable template ("My usual breakfast"). */
export default function SaveMealScreen() {
  const params = useLocalSearchParams<{ meal?: string; date?: string }>();
  const mealType = isMealType(params.meal) ? params.meal : 'breakfast';
  const date = params.date ?? todayLocal();
  const day = useDay(date);
  const save = useSaveMealAsTemplate();
  const [name, setName] = useState(`My ${MEAL_LABELS[mealType].toLowerCase()}`);
  const [touched, setTouched] = useState(false);

  const items = day.data?.meals.find((m) => m.mealType === mealType)?.logs.flatMap((l) => l.items) ?? [];
  const nameError =
    name.trim() === '' ? 'Enter a name' : name.trim().length > 60 ? 'Keep the name under 60 characters' : undefined;

  return (
    <ScreenContainer>
      <StackHeader title="Save as meal" />
      {!day.data ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState icon="silverware-fork-knife" title="Nothing to save" message={`${MEAL_LABELS[mealType]} has no foods yet.`} />
      ) : (
        <>
          <InputField
            label="Name"
            value={name}
            onChangeText={setName}
            onBlur={() => setTouched(true)}
            error={touched ? nameError : undefined}
            autoCapitalize="sentences"
          />
          <Surface padded={false}>
            {items.map((it, i) => (
              <ListRow
                key={it.id}
                title={it.name}
                subtitle={formatQuantity(it.quantity, it.unit)}
                value={formatKcal(it.calories)}
                last={i === items.length - 1}
              />
            ))}
          </Surface>
          <AppText variant="caption">
            Log it again later in one tap from Food → Meals. You can change the servings each time.
          </AppText>
          {save.isError ? <ErrorToast title="Couldn't save this meal" message="Try again." /> : null}
          <Button
            label="Save meal"
            onPress={() => {
              setTouched(true);
              if (nameError) return;
              save.mutate({ name: name.trim(), localDate: date, mealType }, {
                onSuccess: () => {
                  showToast({ type: 'success', text1: 'Meal saved' });
                  goBackOr('/food');
                },
              });
            }}
            loading={save.isPending}
            fullWidth
          />
        </>
      )}
    </ScreenContainer>
  );
}
