/**
 * In-memory fake of `expo-notifications` (mapped in jest config): a schedule
 * and a permission state tests can program through `notif`.
 */
type Scheduled = {
  identifier: string;
  content: { title?: string; body?: string; data?: Record<string, unknown> };
  trigger: unknown;
};

export const AndroidImportance = { LOW: 2, DEFAULT: 3, HIGH: 4 } as const;
export const AndroidNotificationPriority = { LOW: 'low', DEFAULT: 'default', HIGH: 'high' } as const;
export const AndroidNotificationVisibility = { PUBLIC: 1, PRIVATE: 0, SECRET: -1 } as const;
export const SchedulableTriggerInputTypes = { DAILY: 'daily', WEEKLY: 'weekly', DATE: 'date' } as const;

export const notif = {
  granted: true,
  canAskAgain: true,
  /** What the system prompt answers when asked. */
  answer: true,
  scheduled: [] as Scheduled[],
  /** Shown right away (no time trigger), by identifier — like the Android notification shade. */
  presented: new Map<string, Scheduled>(),
  responseListeners: new Set<(r: { notification: { request: { content: Scheduled['content'] } } }) => void>(),
  prompts: 0,
  scheduleCalls: 0,
  cancelCalls: 0,
};

let next = 1;
export function resetNotifications(): void {
  notif.granted = true;
  notif.canAskAgain = true;
  notif.answer = true;
  notif.scheduled = [];
  notif.presented.clear();
  notif.responseListeners.clear();
  notif.prompts = 0;
  notif.scheduleCalls = 0;
  notif.cancelCalls = 0;
}

export function setNotificationHandler(): void {}
export async function setNotificationChannelAsync() {
  return null;
}
export async function getPermissionsAsync() {
  return { granted: notif.granted, canAskAgain: notif.canAskAgain, status: notif.granted ? 'granted' : 'denied' };
}
export async function requestPermissionsAsync() {
  notif.prompts += 1;
  notif.granted = notif.answer;
  return getPermissionsAsync();
}
export async function getAllScheduledNotificationsAsync() {
  return [...notif.scheduled];
}
export async function cancelScheduledNotificationAsync(id: string) {
  notif.cancelCalls += 1;
  notif.scheduled = notif.scheduled.filter((n) => n.identifier !== id);
}
export async function scheduleNotificationAsync(req: { identifier?: string; content: Scheduled['content']; trigger: unknown }) {
  const t = req.trigger as { type?: string } | null;
  if (t == null || t.type == null) {
    // Immediate: shown now, replacing one with the same identifier.
    const identifier = req.identifier ?? `n${next++}`;
    notif.presented.set(identifier, { identifier, content: req.content, trigger: req.trigger });
    return identifier;
  }
  notif.scheduleCalls += 1;
  const identifier = req.identifier ?? `n${next++}`;
  notif.scheduled.push({ identifier, ...req });
  return identifier;
}

export async function dismissNotificationAsync(id: string) {
  notif.presented.delete(id);
}
export function addNotificationResponseReceivedListener(
  fn: (r: { notification: { request: { content: Scheduled['content'] } } }) => void,
) {
  notif.responseListeners.add(fn);
  return { remove: () => notif.responseListeners.delete(fn) };
}
