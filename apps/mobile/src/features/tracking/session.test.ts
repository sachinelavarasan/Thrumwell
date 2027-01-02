import { beforeEach, describe, expect, it } from '@jest/globals';

import { fsMock, resetFileSystem } from '@/test/mocks/expo-file-system';

import { liveNotificationContent } from './live-notification';
import {
  countSteps,
  addFixes,
  clearSession,
  formatClock,
  formatPace,
  gpsLost,
  haversineM,
  intensityFor,
  movingMs,
  newSession,
  paceSecPerKm,
  pause,
  readSession,
  resume,
  updateSession,
  writeSession,
  type LocationFix,
} from './session';

const T0 = 1_700_000_000_000;
/** ~111 m per 0.001° of latitude. */
const fix = (i: number, opts: { acc?: number; dt?: number; lat?: number; speed?: number } = {}): LocationFix => ({
  coords: { latitude: opts.lat ?? 13 + i * 0.001, longitude: 80, accuracy: opts.acc ?? 5, speed: opts.speed ?? null },
  timestamp: T0 + (opts.dt ?? i * 60_000),
});

describe('route recording', () => {
  it('keeps the accepted points, skipping drift, jumps and inaccurate fixes', () => {
    let s = addFixes(newSession('p', 'run', T0), [fix(0), fix(1)]);
    s = addFixes(s, [fix(1, { lat: 13.00102, dt: 90_000 }), fix(2, { acc: 80 }), fix(2, { lat: 14, dt: 120_000 })]);
    s = addFixes(s, [fix(3)]);
    expect(s.route).toEqual([[0, 1, 3].map((i) => ({ lat: 13 + i * 0.001, lon: 80, t: T0 + i * 60_000 }))]);
  });

  it('starts a new segment after a pause, so the gap isn’t drawn', () => {
    let s = addFixes(newSession('p', 'walk', T0), [fix(0), fix(1)]);
    s = pause(s, T0 + 70_000);
    s = resume(s, T0 + 100_000);
    s = addFixes(s, [fix(2), fix(3)]);
    expect(s.route?.map((seg) => seg.length)).toEqual([2, 2]);
    expect(s.distanceM).toBeCloseTo(2 * 111.2, -1);
  });

  it('never mutates the previous session’s route', () => {
    const a = addFixes(newSession('p', 'walk', T0), [fix(0), fix(1)]);
    const before = JSON.stringify(a.route);
    addFixes(a, [fix(2)]);
    expect(JSON.stringify(a.route)).toBe(before);
  });

  it('survives the session file', () => {
    resetFileSystem();
    writeSession(addFixes(newSession('p', 'walk', T0), [fix(0), fix(1)]));
    expect(readSession()?.route).toHaveLength(1);
  });
});

describe('GPS distance', () => {
  it('measures great-circle distance', () => {
    expect(haversineM({ lat: 13, lon: 80 }, { lat: 13.001, lon: 80 })).toBeCloseTo(111.2, 0);
  });

  it('adds up accepted fixes', () => {
    const s = addFixes(
      newSession('p', 'walk', T0),
      [0, 1, 2, 3].map((i) => fix(i)),
    );
    expect(s.distanceM).toBeCloseTo(333.6, 0);
    expect(s.fixes).toBe(4);
  });

  it('ignores inaccurate fixes, GPS jumps and standing-still drift', () => {
    let s = addFixes(newSession('p', 'walk', T0), [fix(0)]);
    s = addFixes(s, [fix(1, { acc: 80 })]); // too inaccurate
    expect(s.distanceM).toBe(0);
    s = addFixes(s, [fix(0, { lat: 13.00002, dt: 30_000 })]); // ~2 m drift
    expect(s.distanceM).toBe(0);
    s = addFixes(s, [fix(0, { lat: 13.05, dt: 60_000 })]); // 5.5 km in 1 min
    expect(s.distanceM).toBe(0);
    s = addFixes(s, [fix(1, { dt: 120_000 })]);
    expect(s.distanceM).toBeCloseTo(111.2, 0);
  });

  it('does not turn GPS jitter into distance while standing or walking slowly', () => {
    // 20 m accuracy, fixes every 4 s scattered 10–19 m around one spot: noise, not 15 km/h.
    const offsets = [0, 0.00012, -0.00005, 0.00017, 0.00002, -0.00009, 0.00015, -0.00012];
    const s = addFixes(
      newSession('p', 'walk', T0),
      offsets.map((o, i) => fix(0, { lat: 13 + o, acc: 20, dt: i * 4000 })),
    );
    expect(s.distanceM).toBe(0);
  });

  it('ignores movement the phone reports as standing still, unless far outside the accuracy', () => {
    let s = addFixes(newSession('p', 'walk', T0), [fix(0, { acc: 8 })]);
    s = addFixes(s, [fix(0, { lat: 13.00012, acc: 8, speed: 0.1, dt: 20_000 })]); // ~13 m, phone says still
    expect(s.distanceM).toBe(0);
    s = addFixes(s, [fix(0, { lat: 13.0003, acc: 8, speed: 0.1, dt: 40_000 })]); // ~33 m: real movement
    expect(s.distanceM).toBeCloseTo(33.4, 0);
  });

  it('rejects jumps by activity: too fast for a walk can still be a run', () => {
    // ~111 m in 20 s = 20 km/h.
    const fast = [fix(0), fix(1, { dt: 20_000 })];
    expect(addFixes(newSession('p', 'walk', T0), fast).distanceM).toBe(0);
    expect(addFixes(newSession('p', 'run', T0), fast).distanceM).toBeCloseTo(111.2, 0);
  });

  it('remembers when GPS was last heard from, even while standing still', () => {
    let s = addFixes(newSession('p', 'walk', T0), [fix(0)]);
    s = addFixes(s, [fix(0, { lat: 13.00001, dt: 600_000 })]); // drift only, 10 min later
    expect(s.distanceM).toBe(0);
    expect(s.last!.t).toBe(T0);
    expect(s.lastSeenAt).toBe(T0 + 600_000);
  });

  it('sorts fixes and skips anything from before the start', () => {
    const s = addFixes(newSession('p', 'walk', T0), [fix(2), fix(0), fix(1), fix(0, { dt: -5_000 })]);
    expect(s.distanceM).toBeCloseTo(222.4, 0);
  });

  it('does not count distance while paused or across the pause gap', () => {
    let s = addFixes(newSession('p', 'run', T0), [fix(0), fix(1)]);
    s = pause(s, T0 + 61_000);
    s = addFixes(s, [fix(5)]);
    expect(s.distanceM).toBeCloseTo(111.2, 0);
    s = resume(s, T0 + 300_000);
    s = addFixes(s, [fix(5, { dt: 310_000 }), fix(6, { dt: 370_000 })]);
    expect(s.distanceM).toBeCloseTo(222.4, 0);
  });
});

describe('time, pace and intensity', () => {
  it('subtracts paused time, including a pause in progress', () => {
    let s = newSession('p', 'walk', T0);
    s = pause(s, T0 + 60_000);
    expect(movingMs(s, T0 + 90_000)).toBe(60_000);
    s = resume(s, T0 + 120_000);
    expect(movingMs(s, T0 + 180_000)).toBe(120_000);
  });

  it('keeps pause steps and only pauses an active session', () => {
    const s = pause(newSession('p', 'walk', T0), T0 + 1000, 120);
    expect(s.steps).toBe(120);
    expect(pause(s, T0 + 2000, 50)).toBe(s);
    expect(resume(newSession('p', 'walk', T0), T0)).toMatchObject({ status: 'active' });
  });

  it('shows pace only once there is enough to measure', () => {
    expect(paceSecPerKm(30, 600_000)).toBeNull();
    expect(paceSecPerKm(1000, 10_000)).toBeNull();
    expect(paceSecPerKm(2000, 600_000)).toBe(300);
    expect(formatPace(300)).toBe('5:00');
    expect(formatPace(null)).toBe('—');
  });

  it('formats the clock', () => {
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(3_725_000)).toBe('1:02:05');
  });

  it('derives intensity from measured speed', () => {
    expect(intensityFor('walk', 4)).toBe('light');
    expect(intensityFor('walk', 5.5)).toBe('moderate');
    expect(intensityFor('walk', 7)).toBe('vigorous');
    expect(intensityFor('run', 6)).toBe('light');
    expect(intensityFor('run', 9)).toBe('moderate');
    expect(intensityFor('run', 12)).toBe('vigorous');
  });
});

describe('steps from the background step counter', () => {
  const T = T0 + 90_000;

  it('counts from the first reading, not from when the phone was switched on', () => {
    let s = countSteps(newSession('p', 'walk', T0), 5000);
    expect(s).toMatchObject({ steps: 0, stepBase: 5000 });
    s = countSteps(s, 6240);
    expect(s.steps).toBe(1240);
    // Nothing new: the same object, so the file isn't rewritten.
    expect(countSteps(s, 6240)).toBe(s);
    expect(countSteps(s, null)).toBe(s);
  });

  it('leaves out steps taken during a pause', () => {
    let s = countSteps(countSteps(newSession('p', 'walk', T0), 100), 300);
    s = pause(s, T);
    expect(countSteps(s, 450)).toBe(s);
    s = countSteps(resume(s, T + 1000), 500);
    expect(s.steps).toBe(200);
    expect(countSteps(s, 560).steps).toBe(260);
  });

  it('survives the phone restarting its count', () => {
    const s = countSteps(countSteps(newSession('p', 'walk', T0), 9000), 9100);
    expect(countSteps(countSteps(s, 3), 13).steps).toBe(110);
  });

  it('shows steps in the notification only when they keep counting with the screen off', () => {
    const s = newSession('p', 'walk', T0);
    expect(liveNotificationContent({ ...s, steps: 80 }, T).title).toBe('Walk · 0.00 km');
    const live = countSteps(countSteps(s, 100), 2030);
    expect(liveNotificationContent(live, T).title).toBe('Walk · 0.00 km · 1,930 steps');
    expect(liveNotificationContent(pause(live, T), T).title).toBe('Walk · 0.00 km · 1,930 steps');
  });
});

describe('session store', () => {
  beforeEach(() => resetFileSystem());

  it('round-trips, updates and clears', () => {
    expect(readSession()).toBeNull();
    writeSession(newSession('p', 'walk', T0));
    updateSession((s) => ({ ...s, steps: 42 }));
    expect(readSession()).toMatchObject({ profileId: 'p', kind: 'walk', steps: 42 });
    clearSession();
    expect(readSession()).toBeNull();
    expect(updateSession((s) => s)).toBeNull();
  });

  it('ignores a damaged session file', () => {
    fsMock.files.set('file:///doc/live-session.json', new TextEncoder().encode('{"version":1'));
    expect(readSession()).toBeNull();
  });
});

describe('GPS signal lost', () => {
  it('flags a recording session that has heard no usable fix for 20 s, and clears with the next fix', () => {
    let s = addFixes(newSession('p', 'run', T0), [fix(0), fix(1)]); // fixes at T0 and T0 + 1 min
    const lastFix = T0 + 60_000;
    expect(gpsLost(s, lastFix + 20_000)).toBe(false);
    expect(gpsLost(s, lastFix + 21_000)).toBe(true);
    s = addFixes(s, [fix(2)]); // T0 + 2 min
    expect(gpsLost(s, T0 + 121_000)).toBe(false);
  });

  it('gives the first fix a minute, and a resumed session a fresh grace period', () => {
    const fresh = newSession('p', 'walk', T0);
    expect(gpsLost(fresh, T0 + 59_000)).toBe(false);
    expect(gpsLost(fresh, T0 + 61_000)).toBe(true);

    const withFix = addFixes(fresh, [fix(0)]);
    const paused = pause(withFix, T0 + 10_000);
    expect(gpsLost(paused, T0 + 600_000)).toBe(false); // paused: not a problem
    const resumed = resume(paused, T0 + 600_000);
    expect(gpsLost(resumed, T0 + 610_000)).toBe(false);
    expect(gpsLost(resumed, T0 + 621_000)).toBe(true);
  });

  it('says so in the notification', () => {
    const s = addFixes(newSession('p', 'run', T0), [fix(0)]);
    expect(liveNotificationContent(s, T0 + 90_000).body).toBe('No GPS signal · 1:30 moving');
  });
});

describe('live notification text', () => {
  it('shows distance in the title and moving time and pace in the body', () => {
    let s = addFixes(
      newSession('p', 'run', T0),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => fix(i, { dt: i * 30_000 })),
    );
    expect(liveNotificationContent(s, T0 + 270_000)).toEqual({ title: 'Run · 1.00 km', body: '4:30 moving · 4:30 /km' });
    s = pause(s, T0 + 270_000);
    expect(liveNotificationContent(s, T0 + 400_000).body).toBe('Paused · 4:30 moving · 4:30 /km');
    expect(liveNotificationContent(newSession('p', 'walk', T0), T0 + 5_000)).toEqual({
      title: 'Walk · 0.00 km',
      body: '0:05 moving · saves after 1:00',
    });
  });
});
