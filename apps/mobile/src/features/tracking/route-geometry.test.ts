import { describe, expect, it } from '@jest/globals';

import { layoutRoute } from './route-geometry';

// ~111 m per 0.001° of latitude.
const north = (from: number, n: number, lon = 80) => Array.from({ length: n }, (_, i) => ({ lat: 13 + (from + i) * 0.001, lon }));

describe('layoutRoute', () => {
  it('needs at least two points and a measured box', () => {
    expect(layoutRoute([[{ lat: 13, lon: 80 }]], 300, 200)).toBeNull();
    expect(layoutRoute([north(0, 3)], 0, 200)).toBeNull();
  });

  it('draws north up, centred, within the padding', () => {
    const l = layoutRoute([north(0, 11)], 300, 200, 20)!;
    expect(l.start.y).toBeGreaterThan(l.end.y); // started south, ended north
    expect(l.start.x).toBeCloseTo(150); // a north-south line is centred horizontally
    expect(l.end.y).toBeCloseTo(20);
    expect(l.start.y).toBeCloseTo(180);
  });

  it('keeps true proportions: an east-west leg is scaled by cos(latitude)', () => {
    const l = layoutRoute([[{ lat: 60, lon: 10 }, { lat: 60, lon: 10.002 }, { lat: 60.001, lon: 10.002 }]], 1000, 1000, 0)!;
    const wide = l.segments[0]![1]!.x - l.segments[0]![0]!.x;
    const tall = l.segments[0]![1]!.y - l.segments[0]![2]!.y;
    // 0.002° of longitude at 60° ≈ 111 m ≈ 0.001° of latitude.
    expect(wide / tall).toBeCloseTo(1, 1);
  });

  it('marks each whole km along the moving distance, not across pauses', () => {
    const l = layoutRoute([north(0, 6), north(20, 6)], 300, 300)!; // two 556 m stretches with a 1.7 km gap
    expect(l.gaps).toHaveLength(1);
    expect(l.distanceM).toBeCloseTo(1112, -1);
    expect(l.kmMarkers.map((m) => m.km)).toEqual([1]);
  });

  it('spaces km labels out on long routes', () => {
    const l = layoutRoute([north(0, 230)], 300, 300)!; // ~25 km
    expect(l.kmMarkers.map((m) => m.km)).toEqual([5, 10, 15, 20, 25].filter((k) => k * 1000 < l.distanceM));
  });
});
