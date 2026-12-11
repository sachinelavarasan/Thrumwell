import { router, type Href } from 'expo-router';

/** Go back if there is history (normal push); otherwise replace with `fallback` (deep link). */
export function goBackOr(fallback: Href): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
