import { zodResolver } from '@hookform/resolvers/zod';
import type { Goal, Profile, WeightUnit } from '@thrumwell/db';
import { suggestPlan, weightFromKg, weightToKg, type Plan } from '@thrumwell/nutrition-core';
import { goBackOr } from '@/lib/navigation';
import { useEffect, useMemo, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { StyleSheet } from 'react-native';

import { ScreenContainer, StackHeader } from '@/components/layout/screen';
import { AppText, Button, ErrorState, LoadingState, Surface } from '@/components/ui';
import { ActiveEnergyGoalSection, DistanceGoalSection } from '@/features/goals/activity-goals';
import { GoalFields } from '@/features/goals/goal-fields';
import { StepsGoalSection } from '@/features/goals/steps-goal';
import { WaterGoalSection } from '@/features/goals/water-goal';
import { targetsSourceFor, targetsToInput } from '@/features/goals/targets';
import { TargetsEditor } from '@/features/goals/targets-editor';
import { useCurrentWeightKg, useGoal, useProfile, useSaveGoal } from '@/features/profile/queries';
import {
  goalSchema,
  targetsSchema,
  type GoalFormInput,
  type GoalFormOutput,
  type TargetsFormInput,
  type TargetsFormOutput,
} from '@/features/profile/schemas';
import { useSettings } from '@/features/settings/use-settings';
import { Space } from '@/theme/tokens';

function EditGoalForm({
  profile,
  goal,
  weightKg,
  weightUnit,
  matchWorkoutDays,
}: {
  profile: Profile;
  goal: Goal;
  weightKg: number;
  weightUnit: WeightUnit;
  matchWorkoutDays: boolean;
}) {
  const save = useSaveGoal();
  const currentWeight = weightFromKg(weightKg, weightUnit);

  const goalForm = useForm<GoalFormInput, unknown, GoalFormOutput>({
    resolver: zodResolver(useMemo(() => goalSchema(weightUnit, currentWeight), [weightUnit, currentWeight])),
    defaultValues: {
      goalType: goal.goalType,
      targetWeight: goal.targetWeightKg != null ? String(weightFromKg(goal.targetWeightKg, weightUnit)) : '',
    },
  });
  const goalType = useWatch({ control: goalForm.control, name: 'goalType' });

  const plan: Plan = useMemo(() => suggestPlan({ ...profile, weightKg, goalType }), [profile, weightKg, goalType]);

  const targetsForm = useForm<TargetsFormInput, unknown, TargetsFormOutput>({
    resolver: zodResolver(targetsSchema),
    defaultValues: targetsToInput(goal),
  });
  const live = useWatch({ control: targetsForm.control });
  const parsed = targetsSchema.safeParse(live);
  const source = parsed.success ? targetsSourceFor(parsed.data, plan) : 'custom';

  // Suggested targets follow the goal type; custom ones stay put.
  const prevPlan = useRef(plan);
  const { reset, getValues } = targetsForm;
  useEffect(() => {
    if (prevPlan.current === plan) return;
    const current = targetsSchema.safeParse(getValues());
    const wasSuggested =
      goal.targetsSource === 'suggested' && current.success && targetsSourceFor(current.data, prevPlan.current) === 'suggested';
    prevPlan.current = plan;
    if (wasSuggested) reset(targetsToInput(plan));
  }, [plan, goal.targetsSource, reset, getValues]);

  const submit = goalForm.handleSubmit((g) =>
    targetsForm.handleSubmit((t) =>
      save.mutate(
        {
          goalType: g.goalType,
          startWeightKg: goal.startWeightKg,
          targetWeightKg: g.targetWeight == null || g.goalType === 'maintain' ? null : weightToKg(g.targetWeight, weightUnit),
          ...t,
          targetsSource: targetsSourceFor(t, plan),
          bmrKcal: plan.bmrKcal,
          tdeeKcal: plan.tdeeKcal,
        },
        { onSuccess: () => goBackOr('/profile') },
      ),
    )(),
  );

  return (
    <>
      <Surface style={styles.section}>
        <AppText variant="h3">Goal</AppText>
        <GoalFields control={goalForm.control} weightUnit={weightUnit} currentWeight={currentWeight} />
      </Surface>
      {matchWorkoutDays ? (
        <AppText variant="bodySecondary">
          These are your average targets. Workout days get more carbs and rest days fewer; pick the days on Profile.
        </AppText>
      ) : null}
      <Surface>
        <TargetsEditor
          control={targetsForm.control}
          suggested={plan}
          source={source}
          onUseSuggested={() => reset(targetsToInput(plan))}
        />
      </Surface>
      {save.isError ? <ErrorState title="Couldn't save" message="Your goal was not changed." /> : null}
      <Button label="Save" onPress={submit} loading={save.isPending} fullWidth />
    </>
  );
}

export default function EditGoalScreen() {
  const profile = useProfile();
  const goal = useGoal();
  const weight = useCurrentWeightKg();
  const settings = useSettings();
  const ready = profile.data && goal.data && weight.data !== undefined && settings.data;

  return (
    <ScreenContainer>
      <StackHeader title="Goal & targets" />
      {ready ? (
        <>
          <EditGoalForm
            profile={profile.data!}
            goal={goal.data!}
            weightKg={weight.data!}
            weightUnit={settings.data!.weightUnit}
            matchWorkoutDays={settings.data!.matchWorkoutDays}
          />
          <Surface>
            <StepsGoalSection />
          </Surface>
          <Surface>
            <DistanceGoalSection />
          </Surface>
          <Surface>
            <ActiveEnergyGoalSection />
          </Surface>
          <Surface>
            <WaterGoalSection />
          </Surface>
        </>
      ) : (
        <LoadingState />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({ section: { gap: Space.md } });
