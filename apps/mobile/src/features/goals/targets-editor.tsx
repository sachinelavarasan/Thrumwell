import { macroCalories, type Plan } from '@thrumwell/nutrition-core';
import { useWatch, type Control } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, FormInput, Surface } from '@/components/ui';
import { formatInt } from '@/features/profile/labels';
import type { TargetsFormInput, TargetsFormOutput } from '@/features/profile/schemas';
import { useTheme } from '@/theme/theme-provider';
import { Radius, Space } from '@/theme/tokens';

const MACROS: { name: keyof TargetsFormInput; label: string }[] = [
  { name: 'proteinTargetG', label: 'Protein' },
  { name: 'carbsTargetG', label: 'Carbs' },
  { name: 'fatTargetG', label: 'Fat' },
  { name: 'fiberTargetG', label: 'Fiber' },
];

export function SourceBadge({ source }: { source: 'suggested' | 'custom' }) {
  const { colors } = useTheme();
  const suggested = source === 'suggested';
  return (
    <View style={[styles.badge, { backgroundColor: suggested ? colors.accentMuted : colors.surfaceMuted }]}>
      <AppText variant="caption" color={suggested ? 'accent' : 'textSecondary'}>
        {suggested ? 'Suggested' : 'Custom'}
      </AppText>
    </View>
  );
}

/**
 * Editable daily targets with the suggestion's working shown (BMR → TDEE),
 * a macro-calorie consistency check, and a one-tap reset to suggested.
 */
export function TargetsEditor({
  control,
  suggested,
  source,
  onUseSuggested,
}: {
  control: Control<TargetsFormInput, unknown, TargetsFormOutput>;
  suggested: Plan | null;
  source: 'suggested' | 'custom';
  onUseSuggested: () => void;
}) {
  const values = useWatch({ control });
  const calories = Number(values.calorieTarget) || 0;
  const fromMacros = macroCalories({
    proteinG: Number(values.proteinTargetG) || 0,
    carbsG: Number(values.carbsTargetG) || 0,
    fatG: Number(values.fatTargetG) || 0,
  });
  const gap = fromMacros - calories;
  const mismatch = calories > 0 && Math.abs(gap) > Math.max(50, calories * 0.05);

  return (
    <View style={styles.stack}>
      {suggested ? (
        <Surface muted style={styles.working}>
          <AppText variant="caption">How the suggestion is worked out</AppText>
          <AppText variant="bodySecondary" color="text">
            BMR {formatInt(suggested.bmrKcal)} kcal × activity = maintenance (TDEE) {formatInt(suggested.tdeeKcal)} kcal, adjusted
            for your goal to {formatInt(suggested.calorieTarget)} kcal. This already includes your usual activity, so logged
            workouts are not added on top.
          </AppText>
        </Surface>
      ) : null}

      <View style={styles.headerRow}>
        <AppText variant="h3">Targets per day</AppText>
        <SourceBadge source={source} />
      </View>

      <FormInput control={control} name="calorieTarget" label="Calories" keyboardType="number-pad" suffix="kcal" maxLength={4} />

      <View style={styles.grid}>
        {MACROS.map((m) => (
          <View key={m.name} style={styles.cell}>
            <FormInput control={control} name={m.name} label={m.label} keyboardType="number-pad" suffix="g" maxLength={3} />
          </View>
        ))}
      </View>

      <AppText variant="caption" color={mismatch ? 'warning' : 'textSecondary'} accessibilityLiveRegion="polite">
        Protein, carbs and fat add up to {formatInt(fromMacros)} kcal
        {mismatch ? ` — ${formatInt(Math.abs(gap))} kcal ${gap > 0 ? 'above' : 'below'} your calorie target.` : '.'}
      </AppText>

      {suggested && source === 'custom' ? (
        <Button label="Use suggested targets" variant="ghost" icon="restore" onPress={onUseSuggested} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.lg },
  working: { gap: Space.xs },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  cell: { width: '47%', flexGrow: 1 },
  badge: { paddingHorizontal: Space.sm, paddingVertical: 2, borderRadius: Radius.pill },
});
