/**
 * The widget's "Log" link, kept while the profile list or the PIN screen is
 * up: the router has no screens then and loses it. Opened once they're past.
 */
const LINK = /^(?:thrumwell:\/\/)?\/?food\/add\/?$/;
/** Coming back to the app can deliver the link just before the PIN screen goes up. */
const JUST_NOW_MS = 3000;

let heldAt: number | null = null;

export function holdLink(path: string): void {
  heldAt = LINK.test(path) ? Date.now() : null;
}

/** The screen to open now that the app's own screens are there, once. */
export function takeHeldLink(): '/food/add' | null {
  const held = heldAt !== null;
  heldAt = null;
  return held ? '/food/add' : null;
}

/** The app's screens are going away: a link from earlier was already handled by the router. */
export function dropOldLink(): void {
  if (heldAt !== null && Date.now() - heldAt > JUST_NOW_MS) heldAt = null;
}
