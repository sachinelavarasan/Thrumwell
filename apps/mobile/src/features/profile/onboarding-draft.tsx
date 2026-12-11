import { createContext, use, useMemo, useState, type ReactNode } from 'react';

import type { BodyFormOutput, GoalFormOutput } from './schemas';

/** In-memory answers carried between onboarding steps (display units). */
interface Draft {
  body: BodyFormOutput | null;
  goal: GoalFormOutput | null;
  setBody: (b: BodyFormOutput) => void;
  setGoal: (g: GoalFormOutput) => void;
}

const DraftContext = createContext<Draft | null>(null);

export function OnboardingDraftProvider({ children }: { children: ReactNode }) {
  const [body, setBody] = useState<BodyFormOutput | null>(null);
  const [goal, setGoal] = useState<GoalFormOutput | null>(null);
  const value = useMemo(() => ({ body, goal, setBody, setGoal }), [body, goal]);
  return <DraftContext value={value}>{children}</DraftContext>;
}

export function useOnboardingDraft(): Draft {
  const ctx = use(DraftContext);
  if (!ctx) throw new Error('useOnboardingDraft must be used within <OnboardingDraftProvider>');
  return ctx;
}
