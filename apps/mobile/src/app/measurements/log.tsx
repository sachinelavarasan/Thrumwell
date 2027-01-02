import { MEASUREMENT_SITES, type BodyMeasurement, type HeightUnit, type MeasurementSite } from '@thrumwell/db';
import { lengthFromCm, lengthToCm } from '@thrumwell/nutrition-core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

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
import { eatenAtFor, todayLocal } from '@/features/food/format';
import { MEASUREMENT_LABELS } from '@/features/progress/format';
import { useDeleteMeasurement, useMeasurement, useSaveMeasurement } from '@/features/progress/queries';
import { useSettings } from '@/features/settings/use-settings';
import { goBackOr } from '@/lib/navigation';

const [MIN_CM, MAX_CM] = [10, 300];

export default function LogMeasurementsScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' && params.id ? params.id : undefined;
  const settings = useSettings();
  const existing = useMeasurement(id ?? '');
  const loading = !settings.data || (id != null && existing.data === undefined);
  return (
    <ScreenContainer ripple>
      <StackHeader title={id ? 'Edit measurements' : 'Log measurements'} />
      {loading ? (
        <LoadingState />
      ) : id && !existing.data ? (
        <ErrorState title="Measurements not found" message="They may have been deleted." />
      ) : (
        <MeasurementForm unit={settings.data!.heightUnit} existing={id ? existing.data! : null} />
      )}
    </ScreenContainer>
  );
}

type Texts = Record<MeasurementSite, string>;

function MeasurementForm({ unit, existing }: { unit: HeightUnit; existing: BodyMeasurement | null }) {
  const today = todayLocal();
  const [date, setDate] = useState(existing?.localDate ?? today);
  const [texts, setTexts] = useState<Texts>(() => {
    const t = {} as Texts;
    for (const s of MEASUREMENT_SITES) t[s] = existing?.[s] != null ? String(lengthFromCm(existing[s]!, unit)) : '';
    return t;
  });
  const [note, setNote] = useState(existing?.note ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const save = useSaveMeasurement();
  const remove = useDeleteMeasurement();

  const lo = Math.round(lengthFromCm(MIN_CM, unit));
  const hi = Math.round(lengthFromCm(MAX_CM, unit));
  const values: Partial<Record<MeasurementSite, number | null>> = {};
  const errors: Partial<Record<MeasurementSite, string>> = {};
  for (const s of MEASUREMENT_SITES) {
    const raw = texts[s].trim().replace(',', '.');
    if (!raw) {
      values[s] = null;
      continue;
    }
    const n = Number(raw);
    const cm = Number.isFinite(n) ? lengthToCm(n, unit) : NaN;
    if (!Number.isFinite(cm) || cm < MIN_CM || cm > MAX_CM) errors[s] = `Enter ${lo}–${hi} ${unit}`;
    else values[s] = cm;
  }
  const empty = MEASUREMENT_SITES.every((s) => values[s] == null) && Object.keys(errors).length === 0;

  const submit = () => {
    setSubmitted(true);
    if (empty || Object.keys(errors).length) return;
    const measuredAt = existing && existing.localDate === date ? existing.measuredAt : eatenAtFor(date);
    save.mutate({ id: existing?.id, input: { ...values, measuredAt, note } }, {
      onSuccess: () => {
        showToast({ type: 'success', text1: 'Measurements saved' });
        goBackOr('/progress?tab=measurements');
      },
    });
  };

  return (
    <>
      <DateSelector value={date} onChange={setDate} />
      {MEASUREMENT_SITES.map((s) => (
        <InputField
          key={s}
          label={MEASUREMENT_LABELS[s]}
          value={texts[s]}
          onChangeText={(t) => setTexts((x) => ({ ...x, [s]: t }))}
          keyboardType="decimal-pad"
          suffix={unit}
          error={errors[s]}
        />
      ))}
      <InputField label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} />
      <AppText variant="caption">
        Fill in only what you measure. Use the same spot each time — waist at the navel, arm and thigh at the widest point.
      </AppText>
      {submitted && empty ? (
        <AppText variant="bodySecondary" color="negative">
          Enter at least one measurement.
        </AppText>
      ) : null}
      {save.isError ? <ErrorToast title="Couldn't save" message="Nothing was saved. Try again." /> : null}
      <Button label={existing ? 'Save changes' : 'Save'} onPress={submit} loading={save.isPending} fullWidth />
      {existing ? (
        <>
          <Button label="Delete" icon="trash-can-outline" variant="danger" onPress={() => setConfirming(true)} fullWidth />
          <ConfirmationDialog
            visible={confirming}
            title="Delete these measurements?"
            message="This can't be undone."
            confirmLabel="Delete"
            destructive
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              remove.mutate(existing.id, {
                onSuccess: () => {
                  showToast({ type: 'success', text1: 'Measurements deleted' });
                  goBackOr('/progress?tab=measurements');
                },
              });
            }}
          />
        </>
      ) : null}
    </>
  );
}
