/**
 * Writes the live numbers into the notification of the GPS service (native
 * code in `modules/step-counter`). Null on installs from before it existed.
 */
import { requireOptionalNativeModule } from 'expo';

interface TrackingNotificationNative {
  update(title: string, body: string): boolean;
}

const native = requireOptionalNativeModule<TrackingNotificationNative>('ThrumwellTrackingNotification');

export const canUpdateTrackingNotification = native !== null;

/** False when that notification isn't showing (yet). */
export function updateTrackingNotification(title: string, body: string): boolean {
  try {
    return native?.update(title, body) ?? false;
  } catch {
    return false;
  }
}
