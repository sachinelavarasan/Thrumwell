/**
 * The phone's step counter, readable with the screen off while a walk or run
 * is tracked (native code in `modules/step-counter`).
 *
 * Installs from before that module existed don't have it, and an over-the-air
 * update can't add it: there, `countsInBackground` is false and steps are
 * counted only while the app is open.
 */
import { requireOptionalNativeModule } from 'expo';

interface StepCounterNative {
  start(): boolean;
  total(): number | null;
  stop(): void;
}

const native = requireOptionalNativeModule<StepCounterNative>('ThrumwellStepCounter');

export const countsInBackground = native !== null;

/** Steps since the phone was switched on, starting the sensor if needed. Null until it has reported. */
export function readStepTotal(): number | null {
  try {
    return native?.start() ? native.total() : null;
  } catch {
    return null;
  }
}

export function stopStepCounter(): void {
  try {
    native?.stop();
  } catch {
    // Already stopped.
  }
}
