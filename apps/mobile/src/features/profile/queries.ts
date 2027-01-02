import type { GoalInput, OnboardingInput, ProfileInput } from '@thrumwell/db';
import type { GoalType } from '@thrumwell/nutrition-core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useRepositories } from '@/database/context';
import { useOptionalProfiles } from '@/database/profiles-context';

export const profileKeys = {
  root: ['profile'] as const,
  onboarded: ['profile', 'onboarded'] as const,
  profile: ['profile', 'me'] as const,
  goal: ['profile', 'goal'] as const,
  weight: ['profile', 'current-weight'] as const,
  targetHistory: ['profile', 'target-history'] as const,
};

export function useOnboarded() {
  const { profile } = useRepositories();
  return useQuery({ queryKey: profileKeys.onboarded, queryFn: () => profile.isOnboarded() });
}

export function useProfile() {
  const { profile } = useRepositories();
  return useQuery({ queryKey: profileKeys.profile, queryFn: () => profile.get() });
}

export function useGoal() {
  const { profile } = useRepositories();
  return useQuery({ queryKey: profileKeys.goal, queryFn: () => profile.getGoal() });
}

/** Every change of targets, oldest first. */
export function useTargetHistory() {
  const { targets } = useRepositories();
  return useQuery({ queryKey: profileKeys.targetHistory, queryFn: () => targets.history() });
}

/** Latest weigh-in → goal start weight → the user's default-weight setting. */
export function useCurrentWeightKg() {
  const { profile, settings } = useRepositories();
  return useQuery({
    queryKey: profileKeys.weight,
    queryFn: () => profile.currentWeightKg() ?? settings.get('defaultBodyweightKg'),
  });
}

function useInvalidateProfile() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: profileKeys.root });
}

export function useCompleteOnboarding() {
  const { profile } = useRepositories();
  const profiles = useOptionalProfiles();
  const invalidate = useInvalidateProfile();
  return useMutation({
    mutationFn: async (input: OnboardingInput) => profile.completeOnboarding(input),
    onSuccess: (_data, input) => {
      profiles?.syncActiveName(input.profile.name);
      return invalidate();
    },
  });
}

/** Saves the profile; suggested targets follow automatically (see repository). */
export function useSaveProfile() {
  const { profile, settings } = useRepositories();
  const profiles = useOptionalProfiles();
  const invalidate = useInvalidateProfile();
  return useMutation({
    mutationFn: async (vars: { profile: ProfileInput; goalType?: GoalType; targetWeightKg?: number | null }) =>
      profile.saveProfileAndRetarget(vars.profile, {
        defaultWeightKg: settings.get('defaultBodyweightKg'),
        goalType: vars.goalType,
        targetWeightKg: vars.targetWeightKg,
      }),
    onSuccess: (_data, vars) => {
      profiles?.syncActiveName(vars.profile.name);
      return invalidate();
    },
  });
}

export function useSaveGoal() {
  const { profile } = useRepositories();
  const invalidate = useInvalidateProfile();
  return useMutation({
    mutationFn: async (goal: GoalInput) => profile.saveGoal(goal),
    onSuccess: invalidate,
  });
}
