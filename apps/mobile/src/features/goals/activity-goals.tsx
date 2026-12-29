import { ACTIVE_KCAL_GOAL_MAX, ACTIVE_KCAL_GOAL_MIN, DISTANCE_GOAL_MAX_KM, DISTANCE_GOAL_MIN_KM } from '@thrumwell/db';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, InputField } from '@/components/ui';
import { parsePositive } from '@/features/food/format';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

interface GoalSpec {
  setting: 'dailyDistanceGoalKm' | 'dailyActiveKcalGoal';
  title: string;
  /** Used in labels: "Set distance goal". */
  noun: string;
  hint: string;
  unit: string;
  placeholder: string;
  min: number;
  max: number;
  decimals: 0 | 1;
}

/** Parse a typed goal, rounded to what the setting keeps. Null when out of range. */
export function parseGoal(text: string, { min, max, decimals }: Pick<GoalSpec, 'min' | 'max' | 'decimals'>): number | null {
  const n = parsePositive(text);
  if (n == null) return null;
  const rounded = Math.round(n * 10 ** decimals) / 10 ** decimals;
  return rounded >= min && rounded <= max ? rounded : null;
}

/** An optional daily goal, saved on its own. */
function DailyGoalSection({ spec }: { spec: GoalSpec }) {
  const settings = useSettings();
  const update = useUpdateSetting();
  const current = settings.data?.[spec.setting] ?? 0;
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const value = text ?? (current > 0 ? String(current) : '');

  const store = (goal: number) => {
    setError(null);
    update.mutate({ key: spec.setting, value: goal }, { onSuccess: () => setText(null) });
  };
  const save = () => {
    const goal = parseGoal(value, spec);
    if (goal == null) setError(`Enter ${spec.min}–${spec.max.toLocaleString('en-US')} ${spec.unit}.`);
    else store(goal);
  };

  return (
    <View style={styles.section}>
      <AppText variant="h3">{spec.title}</AppText>
      <AppText variant="bodySecondary">{spec.hint}</AppText>
      <InputField
        label={`${spec.noun.charAt(0).toUpperCase()}${spec.noun.slice(1)} goal`}
        placeholder={spec.placeholder}
        value={value}
        onChangeText={(t) => {
          setText(t.replace(spec.decimals ? /[^\d.,]/g : /\D/g, ''));
          setError(null);
        }}
        keyboardType={spec.decimals ? 'decimal-pad' : 'number-pad'}
        suffix={spec.unit}
        error={error ?? undefined}
      />
      <View style={styles.row}>
        {current > 0 ? (
          <View style={styles.flex}>
            <Button label={`No ${spec.noun} goal`} variant="secondary" onPress={() => store(0)} disabled={update.isPending} fullWidth />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={`${current > 0 ? 'Update' : 'Set'} ${spec.noun} goal`}
            variant="secondary"
            onPress={save}
            loading={update.isPending}
            disabled={!value || (text === null && current > 0)}
            fullWidth
          />
        </View>
      </View>
    </View>
  );
}

export const DISTANCE_GOAL: GoalSpec = {
  setting: 'dailyDistanceGoalKm',
  title: 'Daily distance',
  noun: 'distance',
  hint: 'Optional. Compared with the distance Health Connect reports for the day.',
  unit: 'km',
  placeholder: 'e.g. 6',
  min: DISTANCE_GOAL_MIN_KM,
  max: DISTANCE_GOAL_MAX_KM,
  decimals: 1,
};

const ACTIVE_GOAL: GoalSpec = {
  setting: 'dailyActiveKcalGoal',
  title: 'Daily active energy',
  noun: 'active energy',
  hint: 'Optional. Compared with active energy from Health Connect. It never changes your food budget.',
  unit: 'kcal',
  placeholder: 'e.g. 400',
  min: ACTIVE_KCAL_GOAL_MIN,
  max: ACTIVE_KCAL_GOAL_MAX,
  decimals: 0,
};

export const DistanceGoalSection = () => <DailyGoalSection spec={DISTANCE_GOAL} />;
export const ActiveEnergyGoalSection = () => <DailyGoalSection spec={ACTIVE_GOAL} />;

const styles = StyleSheet.create({
  section: { gap: Space.md },
  row: { flexDirection: 'row', gap: Space.md },
  flex: { flex: 1 },
});
