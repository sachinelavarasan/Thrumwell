/**
 * Local reminder notifications (plan §14), ported from 1.x. Settings live in
 * SQLite (`reminders` table); this module only mirrors them into the OS
 * schedule. Daily triggers are local, so they fire offline.
 */
import type { ReminderKind, ReminderSettings } from '@thrumwell/db';
import { REMINDER_KINDS } from '@thrumwell/db';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { isQuietRestNotification } from './rest-timer';

const CHANNEL_ID = 'reminders';
const DATA_TAG = 'thrumwell-reminder';

export const REMINDER_COPY: Record<ReminderKind, { label: string; hint: string; title: string; body: string }> = {
  meals: {
    label: 'Meal logging',
    hint: 'Nudges to log around meal times.',
    title: 'Log your meals',
    body: 'Add what you ate so your diary stays up to date.',
  },
  weigh_in: {
    label: 'Weigh-in',
    hint: 'Best first thing in the morning, same time each day.',
    title: 'Time to weigh in',
    body: 'Step on the scale and log your weight.',
  },
  water: {
    label: 'Water',
    hint: 'Space a few nudges across the day.',
    title: 'Drink some water',
    body: 'Have a glass of water.',
  },
  workout: {
    label: 'Workout',
    hint: 'A daily prompt to move — skip it on rest days.',
    title: 'Time to move',
    body: 'Fit in your workout and log it when you’re done.',
  },
};

/** Preset times offered when adding a reminder time. */
export const REMINDER_TIME_PRESETS = ['07:00', '08:00', '09:00', '11:00', '13:00', '15:00', '17:00', '18:00', '19:00', '21:00'];

let handlerSet = false;
/** Show reminders as a banner even while the app is open. Idempotent. */
export function configureNotificationHandler(): void {
  if (handlerSet) return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      // The live tracking counter refreshes every few seconds: never pop it up or make a sound.
      const data = n.request.content.data as { kind?: unknown } | null;
      const live = data?.kind === 'live-tracking';
      // The rest timer on screen already says so.
      const resting = isQuietRestNotification(data);
      const quiet = live || resting;
      return { shouldPlaySound: !quiet, shouldSetBadge: false, shouldShowBanner: !quiet, shouldShowList: !resting };
    },
  });
}

function parseTime(time: string): { hour: number; minute: number } {
  const [h, m] = time.split(':').map(Number);
  return { hour: Number.isFinite(h) ? h! : 20, minute: Number.isFinite(m) ? m! : 0 };
}

/** "8 PM" / "8:30 AM" for 'HH:MM'. */
export function formatReminderTime(time: string): string {
  const { hour, minute } = parseTime(time);
  const period = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0 ? `${h12} ${period}` : `${h12}:${String(minute).padStart(2, '0')} ${period}`;
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

export type PermissionState = 'granted' | 'denied' | 'blocked';

/** Ask when needed. 'blocked' = the system won't show the prompt again (use Settings). */
export async function ensureNotificationPermission(): Promise<PermissionState> {
  await ensureAndroidChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'blocked';
  const next = await Notifications.requestPermissionsAsync();
  return next.granted ? 'granted' : next.canAskAgain ? 'denied' : 'blocked';
}

export async function hasNotificationPermission(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

const slotKey = (kind: ReminderKind, time: string) => `${kind}@${time}`;

/**
 * Reconcile the OS schedule with `settings` per (reminder, time): cancel only
 * slots that are gone, add only new ones, leave the rest. Notifications not
 * tagged as ours are never touched. Returns the number of active slots.
 */
export async function syncReminders(settings: ReminderSettings): Promise<number> {
  await ensureAndroidChannel();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const existing = new Map<string, string>();
  for (const n of scheduled) {
    const d = n.content.data as { tag?: string; reminder?: ReminderKind; time?: string } | null;
    if (d?.tag !== DATA_TAG) continue;
    if (d.reminder && d.time && !existing.has(slotKey(d.reminder, d.time)))
      existing.set(slotKey(d.reminder, d.time), n.identifier);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier); // duplicate / stale
  }

  const wanted = new Set<string>();
  for (const kind of REMINDER_KINDS) {
    if (!settings[kind].enabled) continue;
    for (const time of settings[kind].times) wanted.add(slotKey(kind, time));
  }

  for (const [key, id] of existing) {
    if (!wanted.has(key)) await Notifications.cancelScheduledNotificationAsync(id);
  }
  for (const key of wanted) {
    if (existing.has(key)) continue;
    const [kind, time] = key.split('@') as [ReminderKind, string];
    const { hour, minute } = parseTime(time);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: REMINDER_COPY[kind].title,
        body: REMINDER_COPY[kind].body,
        data: { tag: DATA_TAG, reminder: kind, time },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL_ID },
    });
  }
  return wanted.size;
}

/** Cancel all scheduled Thrumwell reminders (e.g. when switching to an un-onboarded account). */
export async function clearAllReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    const d = n.content.data as { tag?: string } | null;
    if (d?.tag === DATA_TAG) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
}
