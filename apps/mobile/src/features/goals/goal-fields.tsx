import type { WeightUnit } from '@thrumwell/db';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppText, ChoiceList, FormInput } from '@/components/ui';
import { GOAL_LABEL } from '@/features/profile/labels';
import { GOAL_TYPES, type GoalFormInput, type GoalFormOutput } from '@/features/profile/schemas';
import { Space } from '@/theme/tokens';

const GOAL_OPTIONS = GOAL_TYPES.map((g) => ({ value: g, ...GOAL_LABEL[g] }));

export function GoalFields({
  control,
  weightUnit,
  currentWeight,
}: {
  control: Control<GoalFormInput, unknown, GoalFormOutput>;
  weightUnit: WeightUnit;
  /** In display units. */
  currentWeight: number;
}) {
  const goalType = useWatch({ control, name: 'goalType' });
  return (
    <View style={styles.stack}>
      <Controller
        control={control}
        name="goalType"
        render={({ field }) => (
          <ChoiceList accessibilityLabel="Goal" value={field.value} options={GOAL_OPTIONS} onChange={field.onChange} />
        )}
      />
      {goalType !== 'maintain' ? (
        <View style={styles.field}>
          <FormInput
            control={control}
            name="targetWeight"
            label="Target weight (optional)"
            keyboardType="decimal-pad"
            suffix={weightUnit}
            maxLength={5}
            hint={`You weigh ${currentWeight} ${weightUnit} now.`}
          />
        </View>
      ) : (
        <AppText variant="bodySecondary">Targets will hold your current weight steady.</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.xl },
  field: { gap: Space.sm },
});
