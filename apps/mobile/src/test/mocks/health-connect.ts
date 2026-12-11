/**
 * In-memory fake of `react-native-health-connect` (mapped in jest config).
 * Tests program it through `hc` (see `resetHealthConnect`).
 */
type Perm = { accessType: 'read' | 'write'; recordType: string };
type Range = { startTime: string; endTime: string };

export interface FakeSession {
  id: string;
  exerciseType: number;
  title?: string;
  startTime: string;
  endTime: string;
  distanceKm?: number;
  avgHeartRate?: number;
  kcal?: number;
}

export interface FakeDay {
  /** Local date 'YYYY-MM-DD'. */
  date: string;
  steps?: number;
  distanceKm?: number;
  activeKcal?: number;
}

export const SdkAvailabilityStatus = {
  SDK_UNAVAILABLE: 1,
  SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
  SDK_AVAILABLE: 3,
} as const;

export const hc = {
  status: SdkAvailabilityStatus.SDK_AVAILABLE as number,
  /** Record types the user allows when the permission sheet is shown. */
  allow: ['Steps', 'Distance', 'ActiveCaloriesBurned', 'ExerciseSession', 'HeartRate'] as string[],
  granted: [] as Perm[],
  days: [] as FakeDay[],
  sessions: [] as FakeSession[],
  failReads: false,
  requests: 0,
  settingsOpened: 0,
  /** Totals for any other window (e.g. a live-tracked walk): steps and average heart rate. */
  window: { steps: undefined as number | undefined, bpm: undefined as number | undefined },
};

export function resetHealthConnect(): void {
  hc.status = SdkAvailabilityStatus.SDK_AVAILABLE;
  hc.allow = ['Steps', 'Distance', 'ActiveCaloriesBurned', 'ExerciseSession', 'HeartRate'];
  hc.granted = [];
  hc.days = [];
  hc.sessions = [];
  hc.failReads = false;
  hc.requests = 0;
  hc.settingsOpened = 0;
  hc.window = { steps: undefined, bpm: undefined };
}

const inRange = (ms: number, r: Range) => ms >= Date.parse(r.startTime) && ms <= Date.parse(r.endTime);
const guard = () => {
  if (hc.failReads) throw new Error('remote exception');
};

export async function getSdkStatus() {
  return hc.status;
}
export async function initialize() {
  return hc.status === SdkAvailabilityStatus.SDK_AVAILABLE;
}
export async function requestPermission(perms: Perm[]) {
  hc.requests += 1;
  hc.granted = perms.filter((p) => hc.allow.includes(p.recordType));
  return hc.granted;
}
export async function getGrantedPermissions() {
  return hc.granted;
}
export function openHealthConnectSettings() {
  hc.settingsOpened += 1;
}

function dayResult(recordType: string, days: FakeDay[]) {
  const sum = (f: (d: FakeDay) => number | undefined) => days.reduce((a, d) => a + (f(d) ?? 0), 0);
  if (recordType === 'Steps') return { COUNT_TOTAL: sum((d) => d.steps) };
  if (recordType === 'Distance') return { DISTANCE: { inKilometers: sum((d) => d.distanceKm) } };
  if (recordType === 'ActiveCaloriesBurned') return { ACTIVE_CALORIES_TOTAL: { inKilocalories: sum((d) => d.activeKcal) } };
  return {};
}

export async function aggregateGroupByDuration({ recordType, timeRangeFilter }: { recordType: string; timeRangeFilter: Range }) {
  guard();
  const out: { startTime: string; endTime: string; result: unknown }[] = [];
  for (const day of hc.days) {
    const noon = new Date(`${day.date}T12:00:00`).getTime();
    if (!inRange(noon, timeRangeFilter)) continue;
    const start = new Date(`${day.date}T00:00:00`);
    out.push({
      startTime: start.toISOString(),
      endTime: new Date(start.getTime() + 86_400_000).toISOString(),
      result: dayResult(recordType, [day]),
    });
  }
  return out;
}

export async function aggregateRecord({ recordType, timeRangeFilter }: { recordType: string; timeRangeFilter: Range }) {
  guard();
  const s = hc.sessions.find((x) => x.startTime === timeRangeFilter.startTime && x.endTime === timeRangeFilter.endTime);
  if (recordType === 'Distance') return { DISTANCE: s?.distanceKm == null ? undefined : { inKilometers: s.distanceKm } };
  if (recordType === 'HeartRate') return { BPM_AVG: s ? s.avgHeartRate : hc.window.bpm };
  if (recordType === 'Steps' && !s) return { COUNT_TOTAL: hc.window.steps };
  if (recordType === 'ActiveCaloriesBurned')
    return { ACTIVE_CALORIES_TOTAL: s?.kcal == null ? undefined : { inKilocalories: s.kcal } };
  return {};
}

export async function readRecords(recordType: string, { timeRangeFilter }: { timeRangeFilter: Range }) {
  guard();
  if (recordType !== 'ExerciseSession') return { records: [] };
  const records = hc.sessions
    .filter((s) => inRange(Date.parse(s.startTime), timeRangeFilter))
    .map((s) => ({
      exerciseType: s.exerciseType,
      title: s.title,
      startTime: s.startTime,
      endTime: s.endTime,
      metadata: { id: s.id },
    }));
  return { records, pageToken: undefined };
}
