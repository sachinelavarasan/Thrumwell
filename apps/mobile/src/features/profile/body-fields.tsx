import type { HeightUnit, WeightUnit } from '@thrumwell/db';
import { Controller, type Control } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppText, ChoiceList, FormInput, SegmentedControl } from '@/components/ui';
import { Space } from '@/theme/tokens';

import { ACTIVITY_LABEL, SEX_LABEL } from './labels';
import { ACTIVITY_LEVELS, SEXES, type BodyFormInput, type BodyFormOutput } from './schemas';

const SEX_OPTIONS = SEXES.map((s) => ({ value: s, label: SEX_LABEL[s] }));
const ACTIVITY_OPTIONS = ACTIVITY_LEVELS.map((a) => ({ value: a, ...ACTIVITY_LABEL[a] }));

/** Name, sex, age, height, weight and activity — shared by onboarding and Edit profile. */
export function BodyFields({
  control,
  units,
  showWeight = true,
}: {
  control: Control<BodyFormInput, unknown, BodyFormOutput>;
  units: { weight: WeightUnit; height: HeightUnit };
  showWeight?: boolean;
}) {
  return (
    <View style={styles.stack}>
      <FormInput control={control} name="name" label="Name (optional)" autoCapitalize="words" maxLength={40} />
      <View style={styles.field}>
        <AppText variant="caption">Sex</AppText>
        <AppText variant="caption" color="textTertiary">
          Used only by the BMR equation.
        </AppText>
        <Controller
          control={control}
          name="sex"
          render={({ field }) => (
            <SegmentedControl accessibilityLabel="Sex" value={field.value} options={SEX_OPTIONS} onChange={field.onChange} />
          )}
        />
      </View>
      <View style={styles.row}>
        <View style={styles.col}>
          <FormInput control={control} name="age" label="Age" keyboardType="number-pad" suffix="years" maxLength={3} />
        </View>
        <View style={styles.col}>
          <FormInput
            control={control}
            name="height"
            label="Height"
            keyboardType="decimal-pad"
            suffix={units.height}
            maxLength={5}
          />
        </View>
      </View>
      {showWeight ? (
        <FormInput
          control={control}
          name="weight"
          label="Current weight"
          keyboardType="decimal-pad"
          suffix={units.weight}
          maxLength={5}
          hint="Saved as your first weigh-in."
        />
      ) : null}
      <View style={styles.field}>
        <AppText variant="caption">Activity level</AppText>
        <Controller
          control={control}
          name="activityLevel"
          render={({ field }) => (
            <ChoiceList
              accessibilityLabel="Activity level"
              value={field.value}
              options={ACTIVITY_OPTIONS}
              onChange={field.onChange}
            />
          )}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.xl },
  field: { gap: Space.sm },
  row: { flexDirection: 'row', gap: Space.md },
  col: { flex: 1 },
});
