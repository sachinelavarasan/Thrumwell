/**
 * The buzz that comes with a toast. Installs from before expo-haptics was
 * added don't have it; there this does nothing.
 */
import { requireOptionalNativeModule } from 'expo';

export type Feedback = 'success' | 'error' | 'info';

const available = requireOptionalNativeModule('ExpoHaptics') !== null;

export function buzz(kind: Feedback): void {
  if (!available) return;
  // Loaded only when present: importing it without the native part throws.
  const Haptics = require('expo-haptics') as typeof import('expo-haptics');
  const type = { success: 'Success', error: 'Error', info: 'Warning' } as const;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType[type[kind]]).catch(() => {});
}
