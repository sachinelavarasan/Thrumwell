import type { Db } from '../client.js';
import { type ReminderKind, reminders } from '../schema.js';

export const REMINDER_KINDS: readonly ReminderKind[] = ['meals', 'weigh_in', 'water', 'workout'];

export interface Reminder {
  enabled: boolean;
  /** Sorted, unique 'HH:MM' local times; a daily notification fires at each. */
  times: string[];
}

export type ReminderSettings = Record<ReminderKind, Reminder>;

export const DEFAULT_REMINDER_TIMES: Readonly<Record<ReminderKind, readonly string[]>> = {
  meals: ['13:00', '21:00'],
  weigh_in: ['07:00'],
  water: ['09:00', '13:00', '17:00', '21:00'],
  workout: ['18:00'],
};

export const MAX_REMINDER_TIMES = 12;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isReminderTime = (t: unknown): t is string => typeof t === 'string' && TIME_RE.test(t);

/** Valid times only, de-duplicated, ascending, capped. */
export function cleanTimes(times: readonly unknown[]): string[] {
  return [...new Set(times.filter(isReminderTime))].sort().slice(0, MAX_REMINDER_TIMES);
}

function parseTimes(json: string, kind: ReminderKind): string[] {
  try {
    const v: unknown = JSON.parse(json);
    const t = Array.isArray(v) ? cleanTimes(v) : [];
    return t.length ? t : [...DEFAULT_REMINDER_TIMES[kind]];
  } catch {
    return [...DEFAULT_REMINDER_TIMES[kind]];
  }
}

/**
 * Local reminder settings (plan §14). All off until the user turns one on;
 * each kind keeps at least one time. Scheduling with the OS happens in the app.
 */
export function createReminderRepository(db: Db) {
  const getAll = (): ReminderSettings => {
    const rows = new Map(db.select().from(reminders).all().map((r) => [r.kind, r]));
    const out = {} as ReminderSettings;
    for (const kind of REMINDER_KINDS) {
      const row = rows.get(kind);
      out[kind] = row
        ? { enabled: row.enabled, times: parseTimes(row.timesJson, kind) }
        : { enabled: false, times: [...DEFAULT_REMINDER_TIMES[kind]] };
    }
    return out;
  };

  return {
    getAll,

    /** Update one reminder. Empty or invalid `times` keep the previous times. */
    set(kind: ReminderKind, patch: Partial<Reminder>): Reminder {
      if (!REMINDER_KINDS.includes(kind)) throw new RangeError(`Unknown reminder: ${kind}`);
      const current = getAll()[kind];
      const times = patch.times ? cleanTimes(patch.times) : current.times;
      const next: Reminder = {
        enabled: patch.enabled ?? current.enabled,
        times: times.length ? times : current.times,
      };
      const now = Date.now();
      const values = { enabled: next.enabled, timesJson: JSON.stringify(next.times), updatedAt: now };
      db.insert(reminders)
        .values({ kind, ...values })
        .onConflictDoUpdate({ target: reminders.kind, set: values })
        .run();
      return next;
    },
  };
}

export type ReminderRepository = ReturnType<typeof createReminderRepository>;
