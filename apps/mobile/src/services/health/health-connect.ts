/**
 * Android Health Connect import (plan §13). Read-only, optional, and only
 * after the user grants permissions in the system sheet. Everything read is
 * stored locally (tagged as imported) so it stays available offline.
 */
import type { Repositories } from '@thrumwell/db';
import { Platform } from 'react-native';
import * as HC from 'react-native-health-connect';

import { mapSession, syncDays, syncWindowStart, windowDates } from './mapping';

export const HEALTH_RECORD_TYPES = ['Steps', 'Distance', 'ActiveCaloriesBurned', 'ExerciseSession', 'HeartRate'] as const;
export type HealthRecordType = (typeof HEALTH_RECORD_TYPES)[number];

export const HEALTH_RECORD_LABELS: Record<HealthRecordType, string> = {
  Steps: 'Steps',
  Distance: 'Distance',
  ActiveCaloriesBurned: 'Active energy',
  ExerciseSession: 'Exercise sessions',
  HeartRate: 'Heart rate (workout average)',
};

export type HealthAvailability = 'available' | 'update_required' | 'unavailable';

export class HealthError extends Error {
  constructor(
    public readonly kind: 'unavailable' | 'no_permission' | 'failed',
    message: string,
  ) {
    super(message);
    this.name = 'HealthError';
  }
}

let initialized = false;

export async function healthAvailability(): Promise<HealthAvailability> {
  if (Platform.OS !== 'android') return 'unavailable';
  try {
    const status = await HC.getSdkStatus();
    if (status === HC.SdkAvailabilityStatus.SDK_AVAILABLE) return 'available';
    if (status === HC.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update_required';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

async function ensureInitialized(): Promise<void> {
  if (initialized) return;
  if ((await healthAvailability()) !== 'available')
    throw new HealthError('unavailable', 'Health Connect isn’t available on this device.');
  initialized = await HC.initialize();
  if (!initialized) throw new HealthError('unavailable', 'Health Connect couldn’t be started.');
}

const readGranted = (list: readonly { accessType?: string; recordType?: string }[]) =>
  new Set(
    list
      .filter((p) => p.accessType === 'read' && HEALTH_RECORD_TYPES.includes(p.recordType as HealthRecordType))
      .map((p) => p.recordType as HealthRecordType),
  );

/** Record types we may read right now. */
export async function grantedRecordTypes(): Promise<Set<HealthRecordType>> {
  await ensureInitialized();
  return readGranted(await HC.getGrantedPermissions());
}

/** Show the system permission sheet. Returns what the user allowed. */
export async function requestHealthPermissions(): Promise<Set<HealthRecordType>> {
  await ensureInitialized();
  const granted = await HC.requestPermission(
    HEALTH_RECORD_TYPES.map((recordType) => ({ accessType: 'read' as const, recordType })),
  );
  return readGranted(granted);
}

export interface SessionHealth {
  /** Steps recorded during the window; null if Steps isn't allowed or there's none. */
  steps: number | null;
  /** Average heart rate (e.g. from a watch); null if not allowed or none recorded. */
  avgHeartRate: number | null;
}

/**
 * What Health Connect recorded between two instants (e.g. a tracked walk).
 * Never throws: anything unavailable comes back null.
 */
export async function healthBetween(fromMs: number, toMs: number): Promise<SessionHealth> {
  const none: SessionHealth = { steps: null, avgHeartRate: null };
  try {
    await ensureInitialized();
    const granted = readGranted(await HC.getGrantedPermissions());
    const timeRangeFilter = {
      operator: 'between' as const,
      startTime: new Date(fromMs).toISOString(),
      endTime: new Date(toMs).toISOString(),
    };
    const [steps, hr] = await Promise.all([
      granted.has('Steps') ? HC.aggregateRecord({ recordType: 'Steps', timeRangeFilter }).catch(() => null) : null,
      granted.has('HeartRate') ? HC.aggregateRecord({ recordType: 'HeartRate', timeRangeFilter }).catch(() => null) : null,
    ]);
    const count = steps?.COUNT_TOTAL;
    const bpm = hr?.BPM_AVG;
    return {
      steps: typeof count === 'number' && count > 0 ? Math.round(count) : null,
      avgHeartRate: typeof bpm === 'number' && bpm >= 30 && bpm <= 250 ? Math.round(bpm) : null,
    };
  } catch {
    return none;
  }
}

export function openHealthConnect(): void {
  HC.openHealthConnectSettings();
}

export interface HealthSyncResult {
  days: number;
  created: number;
  updated: number;
  duplicates: number;
  removed: number;
  at: number;
}

const iso = (ms: number) => new Date(ms).toISOString();

async function dailyTotals<T extends 'Steps' | 'Distance' | 'ActiveCaloriesBurned'>(
  recordType: T,
  from: number,
  now: number,
  pick: (r: HC.AggregateResult<T>) => number,
): Promise<Map<string, number>> {
  const groups = await HC.aggregateGroupByDuration({
    recordType,
    timeRangeFilter: { operator: 'between', startTime: iso(from), endTime: iso(now) },
    timeRangeSlicer: { duration: 'DAYS', length: 1 },
  });
  const out = new Map<string, number>();
  for (const g of groups) out.set(new Date(g.startTime).toDateString(), pick(g.result));
  return out;
}

/**
 * Pull the sync window from Health Connect into SQLite. Daily totals use
 * Health Connect's own aggregation (it de-duplicates overlapping apps and
 * devices); sessions are upserted by record id, matched against manual
 * workouts, and removed locally if deleted in Health Connect.
 */
export async function syncHealthConnect(
  repos: Pick<Repositories, 'health' | 'settings' | 'profile'>,
  opts: { now?: number; bodyweightKg: number },
): Promise<HealthSyncResult> {
  const now = opts.now ?? Date.now();
  const granted = await grantedRecordTypes();
  if (granted.size === 0) throw new HealthError('no_permission', 'No Health Connect permissions are granted.');
  const days = syncDays(now, repos.settings.get('healthLastSyncAt'));
  const from = syncWindowStart(now, days);

  try {
    const steps = granted.has('Steps') ? await dailyTotals('Steps', from, now, (r) => r.COUNT_TOTAL ?? 0) : null;
    const dist = granted.has('Distance') ? await dailyTotals('Distance', from, now, (r) => r.DISTANCE?.inKilometers ?? 0) : null;
    const active = granted.has('ActiveCaloriesBurned')
      ? await dailyTotals('ActiveCaloriesBurned', from, now, (r) => r.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0)
      : null;
    const dates = windowDates(from, now);
    for (const localDate of dates) {
      const key = new Date(`${localDate}T12:00:00`).toDateString();
      repos.health.setDaily(localDate, {
        steps: steps ? (steps.get(key) ?? 0) : undefined,
        distanceKm: dist ? (dist.get(key) ?? 0) : undefined,
        activeKcal: active ? (active.get(key) ?? 0) : undefined,
      });
    }

    const result: HealthSyncResult = { days: dates.length, created: 0, updated: 0, duplicates: 0, removed: 0, at: now };
    if (granted.has('ExerciseSession')) {
      const seen = new Set<string>();
      let pageToken: string | undefined;
      do {
        const page = await HC.readRecords('ExerciseSession', {
          timeRangeFilter: { operator: 'between', startTime: iso(from), endTime: iso(now) },
          pageSize: 200,
          pageToken,
        });
        for (const rec of page.records) {
          const id = rec.metadata?.id;
          if (!id) continue;
          seen.add(id);
          const window = { operator: 'between' as const, startTime: rec.startTime, endTime: rec.endTime };
          const [d, hr, kcal] = await Promise.all([
            granted.has('Distance') ? HC.aggregateRecord({ recordType: 'Distance', timeRangeFilter: window }) : null,
            granted.has('HeartRate') ? HC.aggregateRecord({ recordType: 'HeartRate', timeRangeFilter: window }) : null,
            granted.has('ActiveCaloriesBurned')
              ? HC.aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter: window })
              : null,
          ]);
          const outcome = repos.health.importSession(
            mapSession(
              { id, exerciseType: rec.exerciseType, title: rec.title, startTime: rec.startTime, endTime: rec.endTime },
              {
                distanceKm: d?.DISTANCE?.inKilometers ?? null,
                avgHeartRate: hr?.BPM_AVG ?? null,
                activeKcal: kcal?.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? null,
                bodyweightKg: opts.bodyweightKg,
              },
            ),
          );
          if (outcome === 'created') result.created += 1;
          else if (outcome === 'updated') result.updated += 1;
          else if (outcome === 'duplicate') result.duplicates += 1;
        }
        pageToken = page.pageToken || undefined;
      } while (pageToken);
      result.removed = repos.health.pruneSessions(from, now, seen);
    }
    repos.settings.set('healthLastSyncAt', now);
    return result;
  } catch (e) {
    if (e instanceof HealthError) throw e;
    throw new HealthError('failed', 'Couldn’t read from Health Connect. Try again.');
  }
}
