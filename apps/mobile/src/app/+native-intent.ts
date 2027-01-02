import { firstMount } from '@/services/first-mount';
import { holdLink } from '@/services/held-link';

/**
 * The link that opened the app, before the router handles it. On a cold start
 * Android can answer before the router has mounted; the router then updates its
 * state too early and React logs "state update on a component that hasn't
 * mounted yet" (expo-router 57, still so in 57.0.32). So the first link waits.
 */
export async function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  holdLink(path);
  if (initial) await firstMount();
  return path;
}
