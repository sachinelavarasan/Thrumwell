import { zodResolver } from '@hookform/resolvers/zod';
import { Redirect, router } from 'expo-router';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { ScreenContainer } from '@/components/layout/screen';
import { Button, LoadingState } from '@/components/ui';
import { GoalFields } from '@/features/goals/goal-fields';
import { useOnboardingDraft } from '@/features/profile/onboarding-draft';
import { goalSchema, type GoalFormInput, type GoalFormOutput } from '@/features/profile/schemas';
import { StepHeader } from '@/features/profile/step-header';
import { useSettings } from '@/features/settings/use-settings';

export default function GoalStep() {
  const { body, goal, setGoal } = useOnboardingDraft();
  const settings = useSettings();
  const weightUnit = settings.data?.weightUnit ?? 'kg';
  const schema = useMemo(() => goalSchema(weightUnit, body?.weight ?? 0), [weightUnit, body?.weight]);
  const { control, handleSubmit } = useForm<GoalFormInput, unknown, GoalFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: {
      goalType: goal?.goalType ?? 'maintain',
      targetWeight: goal?.targetWeight != null ? String(goal.targetWeight) : '',
    },
  });

  // Deep link / reload straight into this step: start from the beginning.
  if (!body) return <Redirect href="/onboarding/body" />;
  if (!settings.data) return <LoadingState />;

  const next = handleSubmit((values) => {
    setGoal(values);
    router.push('/onboarding/targets');
  });

  return (
    <ScreenContainer>
      <StepHeader step={2} total={3} title="Your goal" subtitle="You can change this later in Profile." />
      <GoalFields control={control} weightUnit={weightUnit} currentWeight={body.weight} />
      <Button label="Continue" onPress={next} fullWidth />
    </ScreenContainer>
  );
}
