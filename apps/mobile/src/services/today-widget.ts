/**
 * The home screen widget (native code in `modules/today-widget`). Missing in
 * installs from before it existed, where all of this does nothing.
 */
import { requireOptionalNativeModule } from 'expo';

interface TodayWidgetNative {
  save(snapshot: string): void;
  canAdd(): boolean;
  add(): boolean;
  /** Missing in the first builds with the widget. */
  useLink?(): boolean;
}

const native = requireOptionalNativeModule<TodayWidgetNative>('ThrumwellTodayWidget');

/** All the widget ever gets to see. Kept outside the database, in the app's private storage. */
export type WidgetSnapshot =
  /** Nobody is set up. */
  | { state: 'empty' }
  /** The profile has a PIN, so nothing about it is shown. */
  | { state: 'locked' }
  | {
      state: 'ready';
      date: string;
      calories: number;
      proteinG: number;
      /** [calories, protein g] for today and the days after. */
      targets: Record<string, [number, number]>;
    };

export function saveWidget(snapshot: WidgetSnapshot): void {
  try {
    native?.save(JSON.stringify(snapshot));
  } catch {
    // The widget is an extra: never let it get in the way of the app.
  }
}

export function canAddWidget(): boolean {
  try {
    return native?.canAdd() ?? false;
  } catch {
    return false;
  }
}

export function addWidget(): void {
  try {
    native?.add();
  } catch {
    // The launcher said no; the widget can still be added from the home screen.
  }
}

/**
 * Uses up the link that opened the app. False when it is an old one: Android
 * hands the same link out again when the app restarts, so a widget tap would
 * open Add food on every start after it.
 */
export function takeLaunchLink(): boolean {
  try {
    return native?.useLink?.() ?? true;
  } catch {
    return true;
  }
}
