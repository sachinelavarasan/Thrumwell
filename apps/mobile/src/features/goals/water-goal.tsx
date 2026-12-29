import { WATER_GOAL_MAX_ML, WATER_GOAL_MIN_ML } from '@thrumwell/db';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, InputField } from '@/components/ui';
import { parsePositive } from '@/features/food/format';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

/** Parse a goal typed in litres ("2.5" or "2,5") to ml. Returns null when out of range. */
export function parseWaterGoal(text: string): number | null {
  const litres = parsePositive(text);
  if (litres == null) return null;
  const ml = Math.round(litres * 1000);
  return ml >= WATER_GOAL_MIN_ML && ml <= WATER_GOAL_MAX_ML ? ml : null;
}

/** Daily water goal: optional, saved on its own. No goal = Today only counts what you drink. */
export function WaterGoalSection() {
  const settings = useSettings();
  const update = useUpdateSetting();
  const current = settings.data?.dailyWaterGoalMl ?? 0;
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const value = text ?? (current > 0 ? String(current / 1000) : '');

  const save = () => {
    const goal = parseWaterGoal(value);
    if (goal == null) return setError(`Enter ${WATER_GOAL_MIN_ML / 1000}–${WATER_GOAL_MAX_ML / 1000} litres.`);
    setError(null);
    update.mutate({ key: 'dailyWaterGoalMl', value: goal }, { onSuccess: () => setText(null) });
  };

  const clear = () => {
    setError(null);
    update.mutate({ key: 'dailyWaterGoalMl', value: 0 }, { onSuccess: () => setText(null) });
  };

  return (
    <View style={styles.section}>
      <AppText variant="h3">Daily water</AppText>
      <AppText variant="bodySecondary">Optional. With a goal, Today shows how many glasses are left.</AppText>
      <InputField
        label="Water goal"
        placeholder="e.g. 2.5"
        value={value}
        onChangeText={(t) => {
          setText(t.replace(/[^\d.,]/g, ''));
          setError(null);
        }}
        keyboardType="decimal-pad"
        suffix="L"
        error={error ?? undefined}
      />
      <View style={styles.row}>
        {current > 0 ? (
          <View style={styles.flex}>
            <Button label="No water goal" variant="secondary" onPress={clear} disabled={update.isPending} fullWidth />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={current > 0 ? 'Update water goal' : 'Set water goal'}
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
