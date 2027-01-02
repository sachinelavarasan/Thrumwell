/**
 * "Rest over" while the app is in the background. The timer on screen does
 * its own job, so this stays quiet while that is showing. Optional: without
 * notification permission the timer works the same.
 */
import * as Notifications from 'expo-notifications';

const ID = 'rest-timer';
const CHANNEL_ID = 'rest-timer';

let onScreen = false;
/** Whether the timer itself is on screen. */
export const setRestTimerOnScreen = (v: boolean) => {
  onScreen = v;
};
export const isQuietRestNotification = (data: unknown) => onScreen && (data as { kind?: unknown } | null)?.kind === 'rest-timer';

// One after the other, so a quick skip never loses to the schedule before it.
let queue: Promise<unknown> = Promise.resolve();
const inOrder = (fn: () => Promise<unknown>) => {
  queue = queue.then(fn).catch(() => {}); // Best effort: the workout doesn't depend on it.
  return queue;
};

export const scheduleRestOver = (endsAt: number, body: string) =>
  inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(ID);
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted && !(p.canAskAgain && (await Notifications.requestPermissionsAsync()).granted)) return;
    if (endsAt <= Date.now()) return;
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Rest timer',
      description: 'When the rest between two sets is over.',
      importance: Notifications.AndroidImportance.HIGH,
    });
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: 'Rest over', body, data: { kind: 'rest-timer' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL_ID },
    });
  });

export const cancelRestOver = () =>
  inOrder(async () => {
    await Notifications.cancelScheduledNotificationAsync(ID);
    await Notifications.dismissNotificationAsync(ID);
  });
