import { STEPS_GOAL_MAX, STEPS_GOAL_MIN } from '@thrumwell/db';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, InputField } from '@/components/ui';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

const fmt = (n: number) => n.toLocaleString('en-US');

/** Parse a steps goal the user typed ("8,000" ok). Returns null when out of range. */
export function parseStepsGoal(text: string): number | null {
  const n = Number(text.replace(/[,\s]/g, ''));
  if (!Number.isInteger(n) || n < STEPS_GOAL_MIN || n > STEPS_GOAL_MAX) return null;
  return n;
}

/** Daily steps goal: optional, saved on its own. No goal = no steps ring anywhere. */
export function StepsGoalSection() {
  const settings = useSettings();
  const update = useUpdateSetting();
  const current = settings.data?.dailyStepsGoal ?? 0;
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const value = text ?? (current > 0 ? String(current) : '');

  const save = () => {
    const goal = parseStepsGoal(value);
    if (goal == null) return setError(`Enter ${fmt(STEPS_GOAL_MIN)}–${fmt(STEPS_GOAL_MAX)} steps.`);
    setError(null);
    update.mutate({ key: 'dailyStepsGoal', value: goal }, { onSuccess: () => setText(null) });
  };

  const clear = () => {
    setError(null);
    update.mutate({ key: 'dailyStepsGoal', value: 0 }, { onSuccess: () => setText(null) });
  };

  return (
    <View style={styles.section}>
      <AppText variant="h3">Daily steps</AppText>
      <AppText variant="bodySecondary">
        Optional. With a goal, Activity shows today’s steps as a ring and marks the goal on the weekly chart. Steps come from
        Health Connect.
      </AppText>
      <InputField
        label="Steps goal"
        placeholder="e.g. 8000"
        value={value}
        onChangeText={(t) => {
          setText(t.replace(/[^\d,]/g, ''));
          setError(null);
        }}
        keyboardType="number-pad"
        suffix="steps"
        error={error ?? undefined}
      />
      <View style={styles.row}>
        {current > 0 ? (
          <View style={styles.flex}>
            <Button label="No goal" variant="secondary" onPress={clear} disabled={update.isPending} fullWidth />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={current > 0 ? 'Update steps goal' : 'Set steps goal'}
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

const styles = StyleSheet.create({
  section: { gap: Space.md },
  row: { flexDirection: 'row', gap: Space.md },
  flex: { flex: 1 },
});
