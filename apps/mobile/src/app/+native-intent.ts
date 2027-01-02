import { firstMount } from '@/services/first-mount';
import { holdLink } from '@/services/held-link';
import { takeLaunchLink } from '@/services/today-widget';

/**
 * The link that opened the app, before the router handles it. On a cold start
 * Android can answer before the router has mounted; the router then updates its
 * state too early and React logs "state update on a component that hasn't
 * mounted yet" (expo-router 57, still so in 57.0.32). So the first link waits.
 */
export async function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (initial) await firstMount();
  // Also for a link that arrives while the app runs, so a later restart doesn't repeat it.
  const fresh = takeLaunchLink();
  if (initial && !fresh) return '/';
  holdLink(path);
  return path;
}
