import { describe, expect, it } from '@jest/globals';
import type { Route } from '@thrumwell/db';

import { fastestSplit, kmSplits } from './splits';

/** Metres north to degrees of latitude. */
const LAT = 180 / Math.PI / 6_371_000;

/** One point every 100 m; `secPer100(i)` is the time for that stretch. */
function line(metres: number, secPer100: (i: number) => number, startM = 0, startMs = 0) {
  const pts = [{ lat: startM * LAT, lon: 80, t: startMs }];
  for (let i = 0; i < metres / 100; i++) {
    const prev = pts[pts.length - 1]!;
    pts.push({ lat: (startM + (i + 1) * 100) * LAT, lon: 80, t: prev.t + secPer100(i) * 1000 });
  }
  return pts;
}

describe('kmSplits', () => {
  it('times each kilometre and the leftover', () => {
    const splits = kmSplits([line(2200, (i) => (i < 10 ? 36 : i < 20 ? 33 : 30))], 2.2)!;
    expect(splits.map((s) => [s.label, s.full, Math.round(s.paceMinPerKm * 100) / 100])).toEqual([
      ['1', true, 6],
      ['2', true, 5.5],
      ['0.2', false, 5],
    ]);
    // The leftover is quicker but isn't a whole kilometre.
    expect(fastestSplit(splits).label).toBe('2');
  });

  it('leaves out pauses', () => {
    const first = line(500, () => 36);
    const route: Route = [first, line(1500, () => 36, 500, first.at(-1)!.t + 600_000)];
    expect(kmSplits(route, 2)!.map((s) => Math.round(s.paceMinPerKm * 100) / 100)).toEqual([6, 6]);
  });

  it('gives nothing when the times would be a guess', () => {
    expect(kmSplits([line(1900, () => 36)], 1.9)).toBeNull();
    expect(kmSplits([], 5)).toBeNull();
    expect(kmSplits([line(2200, () => 36)], 3)).toBeNull();
    const [a, b] = [line(2200, () => 36)[0]!, line(2200, () => 36).at(-1)!];
    expect(kmSplits([[a, b]], 2.2)).toBeNull();
  });
});
