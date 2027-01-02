import { zodResolver } from '@hookform/resolvers/zod';
import type { HeightUnit, Profile, WeightUnit } from '@thrumwell/db';
import { ageFromBirthYear, lengthFromCm, lengthToCm, weightFromKg } from '@thrumwell/nutrition-core';
import { goBackOr } from '@/lib/navigation';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorToast, LoadingState, showToast } from '@/components/ui';
import { BodyFields } from '@/features/profile/body-fields';
import { useCurrentWeightKg, useGoal, useProfile, useSaveProfile } from '@/features/profile/queries';
import { bodySchema, type BodyFormInput, type BodyFormOutput } from '@/features/profile/schemas';
import { useSettings } from '@/features/settings/use-settings';

function EditProfileForm({
  profile,
  units,
  currentWeight,
  targetsSuggested,
}: {
  profile: Profile;
  units: { weight: WeightUnit; height: HeightUnit };
  /** Display units; weight is edited through weigh-ins, not here. */
  currentWeight: number;
  targetsSuggested: boolean;
}) {
  const save = useSaveProfile();
  const schema = useMemo(() => bodySchema(units), [units]);
  const { control, handleSubmit } = useForm<BodyFormInput, unknown, BodyFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: profile.name,
      sex: profile.sex,
      age: String(ageFromBirthYear(profile.birthYear)),
      height: String(lengthFromCm(profile.heightCm, units.height)),
      weight: String(currentWeight),
      activityLevel: profile.activityLevel,
    },
  });

  const submit = handleSubmit((v) => {
    save.mutate(
      {
        profile: {
          name: v.name,
          sex: v.sex,
          birthYear: new Date().getFullYear() - v.age,
          heightCm: lengthToCm(v.height, units.height),
          activityLevel: v.activityLevel,
        },
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', text1: 'Profile saved' });
          goBackOr('/profile');
        },
      },
    );
  });

  return (
    <>
      <BodyFields control={control} units={units} showWeight={false} />
      <AppText variant="bodySecondary">
        {targetsSuggested
          ? 'Your targets are suggested, so they will be recalculated from these details.'
          : 'Your targets are custom and will not change. Use "Use suggested targets" in Goal & targets to recalculate.'}
      </AppText>
      {save.isError ? <ErrorToast title="Couldn't save" message="Your profile was not changed." /> : null}
      <Button label="Save" onPress={submit} loading={save.isPending} fullWidth />
    </>
  );
}

export default function EditProfileScreen() {
  const profile = useProfile();
  const goal = useGoal();
  const settings = useSettings();
  const weight = useCurrentWeightKg();

  const ready = profile.data && settings.data && weight.data !== undefined && goal.data !== undefined;
  return (
    <ScreenContainer>
      <StackHeader title="Edit profile" />
      {ready ? (
        <EditProfileForm
          profile={profile.data!}
          units={{ weight: settings.data!.weightUnit, height: settings.data!.heightUnit }}
          currentWeight={weightFromKg(weight.data!, settings.data!.weightUnit)}
          targetsSuggested={goal.data?.targetsSource === 'suggested'}
        />
      ) : (
        <LoadingState />
      )}
    </ScreenContainer>
  );
}
