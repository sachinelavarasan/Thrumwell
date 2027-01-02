import type { BodyweightEntry, WeightUnit } from '@thrumwell/db';
import { weightFromKg, weightToKg } from '@thrumwell/nutrition-core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import {
  AppText,
  Button,
  ConfirmationDialog,
  ErrorState,
  ErrorToast,
  InputField,
  LoadingState,
  showToast,
} from '@/components/ui';
import { DateSelector } from '@/features/calendar/date-selector';
import { eatenAtFor, parsePositive, todayLocal } from '@/features/food/format';
import { useGoal } from '@/features/profile/queries';
import { useDeleteWeight, useUpdateWeight, useWeighIn } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { useLatestWeight, useLogWeight } from '@/features/today/queries';
import { goBackOr } from '@/lib/navigation';
import { Space } from '@/theme/tokens';

const BOUNDS_KG: [number, number] = [20, 400];

export default function LogWeightScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : undefined;
  const settings = useSettings();
  const latest = useLatestWeight();
  const existing = useWeighIn(id ?? '');
  const loading = !settings.data || latest.data === undefined || (id != null && existing.data === undefined);
  return (
    <ScreenContainer ripple>
      <StackHeader title={id ? 'Edit weigh-in' : 'Log weight'} />
      {loading ? (
        <LoadingState />
      ) : id && !existing.data ? (
        <ErrorState title="Weigh-in not found" message="It may have been deleted." />
      ) : (
        <LogWeightForm
          unit={settings.data!.weightUnit}
          existing={id ? existing.data! : null}
          initial={
            id
              ? String(weightFromKg(existing.data!.weightKg, settings.data!.weightUnit))
              : latest.data
                ? String(weightFromKg(latest.data.weightKg, settings.data!.weightUnit))
                : ''
          }
        />
      )}
    </ScreenContainer>
  );
}

function LogWeightForm({ unit, initial, existing }: { unit: WeightUnit; initial: string; existing: BodyweightEntry | null }) {
  const today = todayLocal();
  const [text, setText] = useState(initial);
  const [date, setDate] = useState(existing?.localDate ?? today);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const goal = useGoal();
  const log = useLogWeight();
  const update = useUpdateWeight();
  const remove = useDeleteWeight();

  const value = parsePositive(text);
  const kg = value == null ? null : weightToKg(value, unit);
  const [lo, hi] = BOUNDS_KG.map((b) => Math.round(weightFromKg(b, unit)));
  const error =
    text.trim() === ''
      ? 'Enter your weight'
      : kg == null
        ? 'Enter a valid number'
        : kg < BOUNDS_KG[0] || kg > BOUNDS_KG[1]
          ? `Weight must be between ${lo} and ${hi} ${unit}`
          : undefined;

  const save = () => {
    setTouched(true);
    if (error || kg == null) return;
    const done = {
      onSuccess: () => {
        showToast({ type: 'success', text1: 'Weight saved' });
        goBackOr('/');
      },
    };
    if (existing) {
      const measuredAt = existing.localDate === date ? existing.measuredAt : eatenAtFor(date);
      update.mutate({ id: existing.id, weightKg: kg, measuredAt, note: existing.note }, done);
    } else {
      log.mutate({ weightKg: kg, measuredAt: eatenAtFor(date) }, done);
    }
  };
  const failed = log.isError || update.isError;

  return (
    <>
      <DateSelector value={date} onChange={setDate} />
      <InputField
        label="Weight"
        value={text}
        onChangeText={setText}
        onBlur={() => setTouched(true)}
        keyboardType="decimal-pad"
        selectTextOnFocus
        suffix={unit}
        error={touched ? error : undefined}
      />
      <View style={styles.notes}>
        <AppText variant="caption">Weigh yourself at the same time of day, ideally in the morning, for a fair trend.</AppText>
        {goal.data?.targetsSource === 'suggested' && date === today && !existing ? (
          <AppText variant="caption">Your suggested targets will update to match your new weight.</AppText>
        ) : null}
      </View>
      {failed ? <ErrorToast title="Couldn't save your weight" message="Nothing was saved. Try again." /> : null}
      <Button label={existing ? 'Save changes' : 'Save'} onPress={save} loading={log.isPending || update.isPending} fullWidth />
      {existing ? (
        <>
          <Button
            label="Delete weigh-in"
            icon="trash-can-outline"
            variant="danger"
            onPress={() => setConfirming(true)}
            fullWidth
          />
          <ConfirmationDialog
            visible={confirming}
            title="Delete this weigh-in?"
            message="Your trend is recalculated without it. This can't be undone."
            confirmLabel="Delete"
            destructive
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              remove.mutate(existing.id, {
                onSuccess: () => {
                  showToast({ type: 'success', text1: 'Weigh-in deleted' });
                  goBackOr('/progress?tab=weight');
                },
              });
            }}
          />
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  notes: { gap: Space.xs },
});
