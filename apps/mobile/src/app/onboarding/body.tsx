import { zodResolver } from '@hookform/resolvers/zod';
import type { HeightUnit, WeightUnit } from '@thrumwell/db';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { ScreenContainer } from '@/components/layout/screen';
import { AppText, Button, LoadingState, SegmentedControl, Surface } from '@/components/ui';
import { useOptionalProfiles } from '@/database/profiles-context';
import { useSettings, useUpdateSetting } from '@/features/settings/use-settings';
import { BodyFields } from '@/features/profile/body-fields';
import { useOnboardingDraft } from '@/features/profile/onboarding-draft';
import { bodySchema, type BodyFormInput, type BodyFormOutput } from '@/features/profile/schemas';
import { StepHeader } from '@/features/profile/step-header';
import { Space } from '@/theme/tokens';

const WEIGHT_UNITS = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
] as const satisfies readonly { value: WeightUnit; label: string }[];
const HEIGHT_UNITS = [
  { value: 'cm', label: 'cm' },
  { value: 'in', label: 'in' },
] as const satisfies readonly { value: HeightUnit; label: string }[];

function BodyForm({ weight, height }: { weight: WeightUnit; height: HeightUnit }) {
  const { body, setBody } = useOnboardingDraft();
  const profilesCtx = useOptionalProfiles();
  const rawProfileName = profilesCtx?.activeProfile.name?.trim() ?? '';
  const prefilledName = rawProfileName && !/^Profile \d+$/i.test(rawProfileName) ? rawProfileName : '';
  const update = useUpdateSetting();
  const schema = useMemo(() => bodySchema({ weight, height }), [weight, height]);
  const { control, handleSubmit } = useForm<BodyFormInput, unknown, BodyFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: body
      ? { ...body, age: String(body.age), height: String(body.height), weight: String(body.weight) }
      : { name: prefilledName, sex: 'female', age: '', height: '', weight: '', activityLevel: 'light' },
  });

  const next = handleSubmit((values) => {
    setBody(values);
    router.push('/onboarding/goal');
  });

  return (
    <>
      <Surface style={styles.units}>
        <AppText variant="caption">Units</AppText>
        <View style={styles.unitRow}>
          <View style={styles.unit}>
            <SegmentedControl
              accessibilityLabel="Weight unit"
              value={weight}
              options={WEIGHT_UNITS}
              onChange={(value) => update.mutate({ key: 'weightUnit', value })}
            />
          </View>
          <View style={styles.unit}>
            <SegmentedControl
              accessibilityLabel="Height unit"
              value={height}
              options={HEIGHT_UNITS}
              onChange={(value) => update.mutate({ key: 'heightUnit', value })}
            />
          </View>
        </View>
      </Surface>
      <BodyFields control={control} units={{ weight, height }} />
      <Button label="Continue" onPress={next} fullWidth />
    </>
  );
}

export default function BodyStep() {
  const settings = useSettings();
  return (
    <ScreenContainer>
      <StepHeader step={1} total={3} title="About you" subtitle="Used to estimate how much energy you burn each day." />
      {settings.data ? (
        // Re-mount the form when units change so validation bounds follow.
        <BodyForm
          key={`${settings.data.weightUnit}-${settings.data.heightUnit}`}
          weight={settings.data.weightUnit}
          height={settings.data.heightUnit}
        />
      ) : (
        <LoadingState />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  units: { gap: Space.sm },
  unitRow: { flexDirection: 'row', gap: Space.md },
  unit: { flex: 1 },
});
