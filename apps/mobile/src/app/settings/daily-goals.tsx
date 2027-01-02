import type { AppSettings } from '@thrumwell/db';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ErrorState,
  ErrorToast,
  IconBadge,
  InputField,
  LoadingState,
  Surface,
  showToast,
} from '@/components/ui';
import { DAILY_GOALS, dailyGoalText, parseDailyGoal, type DailyGoalKey, type DailyGoalSpec } from '@/features/goals/daily-goals';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

const rangeError = (s: DailyGoalSpec) => `Enter ${s.min}–${s.max.toLocaleString('en-US')} ${s.unit}, or leave it empty.`;

/** The four optional daily goals. An empty field is no goal: nothing is assumed. */
export default function DailyGoalsScreen() {
  const settings = useSettings();
  return (
    <ScreenContainer>
      <StackHeader title="Daily goals" />
      {settings.isError ? (
        <ErrorState title="Couldn't load your goals" onRetry={() => void settings.refetch()} />
      ) : !settings.data ? (
        <LoadingState />
      ) : (
        <GoalsForm settings={settings.data} />
      )}
    </ScreenContainer>
  );
}

function GoalsForm({ settings }: { settings: AppSettings }) {
  const update = useUpdateSetting();
  const [texts, setTexts] = useState(
    () => Object.fromEntries(DAILY_GOALS.map((s) => [s.key, dailyGoalText(settings[s.key], s)])) as Record<DailyGoalKey, string>,
  );
  const [errors, setErrors] = useState<Partial<Record<DailyGoalKey, string>>>({});
  const [failed, setFailed] = useState(false);

  const save = async () => {
    const parsed = DAILY_GOALS.map((spec) => ({ spec, value: parseDailyGoal(texts[spec.key], spec) }));
    const bad = parsed.filter((p) => p.value === null);
    setErrors(Object.fromEntries(bad.map((p) => [p.spec.key, rangeError(p.spec)])));
    setFailed(false);
    if (bad.length > 0) return;
    try {
      for (const { spec, value } of parsed) {
        if (value !== settings[spec.key]) await update.mutateAsync({ key: spec.key, value: value! });
      }
      showToast({ type: 'success', text1: 'Daily goals saved' });
      goBackOr('/profile');
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <AppText variant="bodySecondary">
        All optional. Leave a field empty for no goal. Steps, distance and active energy come from Health Connect.
      </AppText>
      <Surface style={styles.card}>
        {DAILY_GOALS.map((spec) => (
          <View key={spec.key} style={styles.row}>
            <View style={styles.badge}>
              <IconBadge icon={spec.icon} tone={spec.tone} size={40} />
            </View>
            <View style={styles.flex}>
              <InputField
                label={spec.label}
                value={texts[spec.key]}
                onChangeText={(t) => {
                  const clean = t.replace(spec.decimals ? /[^\d.,]/g : /[^\d,]/g, '');
                  setTexts((all) => ({ ...all, [spec.key]: clean }));
                  setErrors((all) => ({ ...all, [spec.key]: undefined }));
                }}
                placeholder={spec.placeholder}
                keyboardType={spec.decimals ? 'decimal-pad' : 'number-pad'}
                suffix={spec.unit}
                hint={spec.hint}
                error={errors[spec.key]}
              />
            </View>
          </View>
        ))}
      </Surface>
      {failed ? <ErrorToast title="Couldn't save your goals" message="Try again." /> : null}
      <Button label="Save" onPress={() => void save()} loading={update.isPending} fullWidth />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: Space.xl },
  row: { flexDirection: 'row', gap: Space.md },
  // Lines the badge up with the input rather than its label.
  badge: { paddingTop: Space.xxl },
});
