import { zodResolver } from '@hookform/resolvers/zod';
import { lengthToCm, suggestPlan, weightToKg } from '@thrumwell/nutrition-core';
import { Redirect, router } from 'expo-router';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ScreenContainer } from '@/components/layout/screen';
import { Button, ErrorState, LoadingState } from '@/components/ui';
import { targetsSourceFor, targetsToInput } from '@/features/goals/targets';
import { TargetsEditor } from '@/features/goals/targets-editor';
import { useOnboardingDraft } from '@/features/profile/onboarding-draft';
import { useCompleteOnboarding } from '@/features/profile/queries';
import { targetsSchema, type TargetsFormInput, type TargetsFormOutput } from '@/features/profile/schemas';
import { StepHeader } from '@/features/profile/step-header';
import { useSettings } from '@/features/settings/use-settings';

export default function TargetsStep() {
  const { body, goal } = useOnboardingDraft();
  const settings = useSettings();
  const complete = useCompleteOnboarding();

  const metric = useMemo(() => {
    if (!body || !goal || !settings.data) return null;
    const { weightUnit, heightUnit } = settings.data;
    return {
      heightCm: lengthToCm(body.height, heightUnit),
      weightKg: weightToKg(body.weight, weightUnit),
      targetWeightKg:
        goal.targetWeight == null || goal.goalType === 'maintain' ? null : weightToKg(goal.targetWeight, weightUnit),
      birthYear: new Date().getFullYear() - body.age,
    };
  }, [body, goal, settings.data]);

  const plan = useMemo(
    () =>
      body && goal && metric
        ? suggestPlan({
            sex: body.sex,
            birthYear: metric.birthYear,
            heightCm: metric.heightCm,
            weightKg: metric.weightKg,
            activityLevel: body.activityLevel,
            goalType: goal.goalType,
          })
        : null,
    [body, goal, metric],
  );

  const { control, handleSubmit, reset } = useForm<TargetsFormInput, unknown, TargetsFormOutput>({
    resolver: zodResolver(targetsSchema),
    defaultValues: plan ? targetsToInput(plan) : undefined,
  });
  const live = useWatch({ control });
  const parsed = targetsSchema.safeParse(live);
  const source = parsed.success ? targetsSourceFor(parsed.data, plan) : 'custom';

  if (!body) return <Redirect href="/onboarding/body" />;
  if (!goal) return <Redirect href="/onboarding/goal" />;
  if (!plan || !metric) return <LoadingState />;

  const finish = handleSubmit((targets) => {
    complete.mutate(
      {
        profile: {
          name: body.name,
          sex: body.sex,
          birthYear: metric.birthYear,
          heightCm: metric.heightCm,
          activityLevel: body.activityLevel,
        },
        goal: {
          goalType: goal.goalType,
          startWeightKg: metric.weightKg,
          targetWeightKg: metric.targetWeightKg,
          ...targets,
          targetsSource: targetsSourceFor(targets, plan),
          bmrKcal: plan.bmrKcal,
          tdeeKcal: plan.tdeeKcal,
        },
        weightKg: metric.weightKg,
      },
      { onSuccess: () => router.replace('/') },
    );
  });

  return (
    <ScreenContainer>
      <StepHeader step={3} total={3} title="Daily targets" subtitle="Suggested from your answers. Adjust anything you like." />
      <TargetsEditor control={control} suggested={plan} source={source} onUseSuggested={() => reset(targetsToInput(plan))} />
      {complete.isError ? <ErrorState title="Couldn't save" message="Nothing was saved. Please try again." /> : null}
      <Button label="Start tracking" onPress={finish} loading={complete.isPending} fullWidth />
    </ScreenContainer>
  );
}
