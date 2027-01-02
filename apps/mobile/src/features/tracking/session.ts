/**
 * Live walk/run session: pure maths plus a tiny file store.
 *
 * The session lives in a JSON file (not SQLite) because the background
 * location task writes to it while the app may be in the background, and it
 * must survive the UI unmounting. All reads and writes are synchronous, so
 * each read-modify-write is atomic on the single JS thread.
 */
import type { CardioIntensity } from '@thrumwell/db';
import { File, Paths } from 'expo-file-system';

export type TrackKind = 'walk' | 'run';

export interface TrackPoint {
  lat: number;
  lon: number;
  /** Epoch ms. */
  t: number;
}

export interface LiveSession {
  version: 1;
  /** Account the session belongs to; it's saved into that account only. */
  profileId: string;
  kind: TrackKind;
  startedAt: number;
  status: 'active' | 'paused';
  /** When the current pause began (null while active). */
  pausedAt: number | null;
  /** Total paused time before the current pause. */
  pausedMs: number;
  /** GPS distance, metres. */
  distanceM: number;
  /** Last accepted fix; null after a pause so the gap isn't counted. */
  last: TrackPoint | null;
  /** Accepted GPS fixes (for "waiting for GPS"). */
  fixes: number;
  /** Time of the latest accurate fix, moving or not: the best end time if Android stops the app. */
  lastSeenAt?: number | null;
  /** When the session was last resumed (GPS gets a fresh grace period). */
  resumedAt?: number | null;
  /**
   * Steps so far. With the background step counter this is always current;
   * without it, only finished segments counted while the app was open.
   */
  steps: number;
  /**
   * The step counter's reading when `steps` was last brought up to date; null
   * after a pause, so steps taken during it aren't counted. Missing when the
   * background step counter isn't in use.
   */
  stepBase?: number | null;
  /**
   * Accepted GPS points for the route map, one segment per stretch of moving:
   * a pause (or a restart after Android stopped the app) begins a new one, so
   * the gap isn't drawn. Optional: sessions started before routes had none.
   */
  route?: TrackPoint[][];
}

export interface LocationFix {
  coords: { latitude: number; longitude: number; accuracy: number | null; speed?: number | null };
  timestamp: number;
}

/** Fixes less accurate than this are ignored. */
export const MAX_ACCURACY_M = 20;
/**
 * Faster than this between fixes is a GPS jump, not walking or running:
 * 12.6 km/h is beyond a brisk walk, 29 km/h beyond a sprint.
 */
export const MAX_SPEED_MS: Record<TrackKind, number> = { walk: 3.5, run: 8 };
/** Movement below this is treated as GPS drift while standing still. */
export const MIN_STEP_M = 4;
/** The phone's own speed below this (m/s) means standing still. */
export const STILL_SPEED_MS = 0.5;
/** Shorter sessions aren't saved as workouts. */
export const MIN_SAVE_MS = 60_000;

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres. */
export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function newSession(profileId: string, kind: TrackKind, now: number): LiveSession {
  return {
    version: 1,
    profileId,
    kind,
    startedAt: now,
    status: 'active',
    pausedAt: null,
    pausedMs: 0,
    distanceM: 0,
    last: null,
    fixes: 0,
    steps: 0,
  };
}

/** Fold new GPS fixes into the session, dropping inaccurate fixes, jumps and drift. */
export function addFixes(s: LiveSession, fixes: readonly LocationFix[]): LiveSession {
  if (s.status !== 'active') return s;
  let { distanceM, last, fixes: count } = s;
  let lastSeenAt = s.lastSeenAt ?? null;
  // Copied on the first change only; earlier segments are shared, never mutated.
  let route: TrackPoint[][] | undefined;
  const addPoint = (p: TrackPoint, newSegment: boolean) => {
    route ??= (s.route ?? []).map((seg, i, all) => (i === all.length - 1 ? [...seg] : seg));
    if (newSegment || route.length === 0) route.push([p]);
    else route[route.length - 1]!.push(p);
  };
  const sorted = [...fixes].sort((a, b) => a.timestamp - b.timestamp);
  for (const f of sorted) {
    const acc = f.coords.accuracy ?? Infinity;
    if (acc > MAX_ACCURACY_M) continue;
    if (f.timestamp < s.startedAt) continue;
    const p: TrackPoint = { lat: f.coords.latitude, lon: f.coords.longitude, t: f.timestamp };
    count += 1;
    lastSeenAt = Math.max(lastSeenAt ?? 0, p.t);
    if (!last) {
      last = p;
      addPoint(p, true);
      continue;
    }
    if (p.t <= last.t) continue;
    const d = haversineM(last, p);
    // Drift: a fix can be off by its accuracy, so movement within it isn't counted. The anchor
    // stays put, so slow real movement still adds up once it clears the accuracy circle.
    if (d < Math.max(MIN_STEP_M, acc)) continue;
    // The phone itself says it's still: the gap is noise unless it is well outside the accuracy.
    const speed = f.coords.speed;
    if (speed != null && speed >= 0 && speed < STILL_SPEED_MS && d < 2 * acc) continue;
    if (d / ((p.t - last.t) / 1000) > MAX_SPEED_MS[s.kind]) continue; // jump
    distanceM += d;
    last = p;
    addPoint(p, false);
  }
  if (distanceM === s.distanceM && last === s.last && count === s.fixes) return s;
  return { ...s, distanceM, last, fixes: count, lastSeenAt, ...(route ? { route } : {}) };
}

/** Add the steps taken since the last reading. `total` is the phone's own running count since it was switched on. */
export function countSteps(s: LiveSession, total: number | null): LiveSession {
  if (s.status !== 'active' || total == null || total === s.stepBase) return s;
  // First reading, first after a pause, or the phone restarted: nothing to compare with yet.
  const taken = s.stepBase == null || total < s.stepBase ? 0 : total - s.stepBase;
  return { ...s, steps: s.steps + taken, stepBase: total };
}

/** Steps are being counted with the screen off too, so the number is safe to show anywhere. */
export const stepsAreLive = (s: LiveSession) => s.stepBase !== undefined;

export function pause(s: LiveSession, now: number, liveSteps = 0): LiveSession {
  if (s.status !== 'active') return s;
  return {
    ...s,
    status: 'paused',
    pausedAt: now,
    last: null,
    steps: s.steps + liveSteps,
    ...(stepsAreLive(s) ? { stepBase: null } : {}),
  };
}

export function resume(s: LiveSession, now: number): LiveSession {
  if (s.status !== 'paused' || s.pausedAt == null) return s;
  return { ...s, status: 'active', pausedAt: null, pausedMs: s.pausedMs + Math.max(0, now - s.pausedAt), resumedAt: now };
}

/** No usable GPS fix for this long while recording = signal lost (fixes normally arrive every ~4 s). */
export const GPS_LOST_MS = 20_000;
/** A first fix can take a while (cold start, indoors); after this, "Finding GPS…" becomes a problem. */
export const GPS_FIRST_FIX_MS = 60_000;

/**
 * Recording, but GPS has gone quiet: location switched off, or no accurate
 * fix (indoors, tunnel). Time keeps counting; distance resumes with the
 * next fix.
 */
export function gpsLost(s: LiveSession, now: number): boolean {
  if (s.status !== 'active') return false;
  const since = Math.max(s.startedAt, s.resumedAt ?? 0);
  if (s.fixes === 0) return now - since > GPS_FIRST_FIX_MS;
  const heard = Math.max(since, s.lastSeenAt ?? 0, s.last?.t ?? 0);
  return now - heard > GPS_LOST_MS;
}

/** Moving time: wall time minus pauses. */
export function movingMs(s: LiveSession, now: number): number {
  const paused = s.pausedMs + (s.pausedAt != null ? Math.max(0, now - s.pausedAt) : 0);
  return Math.max(0, now - s.startedAt - paused);
}

/** Seconds per km, or null until there's enough distance for a meaningful pace. */
export function paceSecPerKm(distanceM: number, ms: number): number | null {
  if (distanceM < 50 || ms < 30_000) return null;
  return ms / 1000 / (distanceM / 1000);
}

export function formatPace(secPerKm: number | null): string {
  if (secPerKm == null || !Number.isFinite(secPerKm)) return '—';
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const formatKm = (m: number) => (m / 1000).toFixed(2);

/** Intensity from measured average speed (km/h); used for the MET-based calorie estimate. */
export function intensityFor(kind: TrackKind, kmh: number): CardioIntensity {
  if (kind === 'walk') return kmh >= 6.4 ? 'vigorous' : kmh >= 4.8 ? 'moderate' : 'light';
  return kmh >= 10 ? 'vigorous' : kmh >= 7 ? 'moderate' : 'light';
}

export const KIND_LABEL: Record<TrackKind, string> = { walk: 'Walk', run: 'Run' };

// ───────────────────────────── store ─────────────────────────────

const sessionFile = () => new File(Paths.document, 'live-session.json');

function isSession(v: unknown): v is LiveSession {
  const s = v as Partial<LiveSession> | null;
  return (
    !!s &&
    s.version === 1 &&
    typeof s.profileId === 'string' &&
    (s.kind === 'walk' || s.kind === 'run') &&
    typeof s.startedAt === 'number' &&
    (s.status === 'active' || s.status === 'paused') &&
    typeof s.distanceM === 'number' &&
    typeof s.steps === 'number'
  );
}

export function readSession(): LiveSession | null {
  try {
    const f = sessionFile();
    if (!f.exists) return null;
    const v: unknown = JSON.parse(f.textSync());
    return isSession(v) ? v : null;
  } catch {
    return null;
  }
}

export function writeSession(s: LiveSession): void {
  sessionFile().write(JSON.stringify(s));
}

export function clearSession(): void {
  try {
    const f = sessionFile();
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}

/** Read-modify-write; a no-op when there's no session. */
export function updateSession(fn: (s: LiveSession) => LiveSession): LiveSession | null {
  const s = readSession();
  if (!s) return null;
  const next = fn(s);
  if (next !== s) writeSession(next);
  return next;
}
