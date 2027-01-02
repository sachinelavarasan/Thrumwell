import { router, type Href } from 'expo-router';

/** How the screen on top closes itself, when it has its own way (see components/layout/ripple). */
let closer: ((then: () => void) => void) | null = null;

export function setCloser(close: typeof closer): void {
  closer = close;
}

/** Leaves the screen on top: it plays its closing animation first, if it has one. */
export function leave(go: () => void): void {
  if (closer) closer(go);
  else go();
}

/** Go back if there is history (normal push); otherwise replace with `fallback` (deep link). */
export function goBackOr(fallback: Href): void {
  leave(() => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  });
}
