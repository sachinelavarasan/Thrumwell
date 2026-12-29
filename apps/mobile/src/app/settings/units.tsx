import type { HeightUnit, WeightUnit } from '@thrumwell/db';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, ErrorState, LoadingState, SegmentedControl, Surface } from '@/components/ui';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

const WEIGHT_OPTIONS = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
] as const satisfies readonly { value: WeightUnit; label: string }[];

const HEIGHT_OPTIONS = [
  { value: 'cm', label: 'cm' },
  { value: 'in', label: 'in' },
] as const satisfies readonly { value: HeightUnit; label: string }[];

const FOOD_UNIT_OPTIONS = [
  { value: 'g', label: 'grams' },
  { value: 'oz', label: 'ounces' },
] as const satisfies readonly { value: 'g' | 'oz'; label: string }[];

const WEEK_OPTIONS = [
  { value: 1, label: 'Monday' },
  { value: 0, label: 'Sunday' },
] as const satisfies readonly { value: 0 | 1; label: string }[];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="caption">{label}</AppText>
      {children}
    </View>
  );
}

export default function UnitsScreen() {
  const settings = useSettings();
  const update = useUpdateSetting();
  return (
    <ScreenContainer>
      <StackHeader title="Units & calendar" />
      {settings.isPending ? (
        <LoadingState />
      ) : settings.isError ? (
        <ErrorState message="Couldn't read your preferences." onRetry={() => void settings.refetch()} />
      ) : (
        <Surface style={styles.group}>
        <Field label="Weight">
          <SegmentedControl
            accessibilityLabel="Weight unit"
            value={settings.data.weightUnit}
            options={WEIGHT_OPTIONS}
            onChange={(value) => update.mutate({ key: 'weightUnit', value })}
          />
        </Field>
        <Field label="Height & measurements">
          <SegmentedControl
            accessibilityLabel="Height unit"
            value={settings.data.heightUnit}
            options={HEIGHT_OPTIONS}
            onChange={(value) => update.mutate({ key: 'heightUnit', value })}
          />
        </Field>
        <Field label="Food amounts">
          <SegmentedControl
            accessibilityLabel="Food amount unit"
            value={settings.data.foodUnit}
            options={FOOD_UNIT_OPTIONS}
            onChange={(value) => update.mutate({ key: 'foodUnit', value })}
          />
        </Field>
        <Field label="Week starts on">
          <SegmentedControl
            accessibilityLabel="First day of the week"
            value={settings.data.weekStartsOn}
            options={WEEK_OPTIONS}
            onChange={(value) => update.mutate({ key: 'weekStartsOn', value })}
          />
        </Field>
        </Surface>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  group: { gap: Space.xl },
  field: { gap: Space.sm },
});
