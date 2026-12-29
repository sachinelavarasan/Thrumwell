import { describe, expect, it } from 'vitest';
import { decodeRoute, encodeRoute, haversineM, MAX_ROUTE_POINTS, prepareRoute, routePointCount, simplifySegment } from './route.js';

const T0 = 1_800_000_000_000;

describe('route encoding', () => {
  it('round-trips at ~1 m precision and whole seconds', () => {
    const route = [[{ lat: 13.0827123, lon: 80.2707456, t: T0 + 1499 }, { lat: 13.0830001, lon: 80.271, t: T0 + 8000 }]];
    expect(decodeRoute(encodeRoute(route, T0), T0)).toEqual([
      [
        { lat: 13.08271, lon: 80.27075, t: T0 + 1000 },
        { lat: 13.083, lon: 80.271, t: T0 + 8000 },
      ],
    ]);
  });

  it('reads damaged values as no route instead of throwing', () => {
    expect(decodeRoute('not json', T0)).toEqual([]);
    expect(decodeRoute('{"a":1}', T0)).toEqual([]);
    expect(decodeRoute('[[["x",1,2],[91,0,1],[1,2]],[]]', T0)).toEqual([]);
  });
});

describe('prepareRoute', () => {
  it('keeps corners, drops points on a straight line, and drops bad points and empty segments', () => {
    const line = Array.from({ length: 20 }, (_, i) => ({ lat: 13 + i * 0.0001, lon: 80, t: T0 + i * 1000 }));
    const corner = { lat: 13.0019, lon: 80.002, t: T0 + 30_000 };
    const out = prepareRoute([[...line, corner, { lat: NaN, lon: 80, t: T0 + 31_000 }], []]);
    expect(out).toEqual([[line[0], line[19], corner]]);
  });

  it('caps very long routes but keeps each segment’s ends', () => {
    // A zig-zag nothing can simplify away.
    const zig = Array.from({ length: MAX_ROUTE_POINTS * 2 }, (_, i) => ({ lat: 13 + i * 0.0001, lon: 80 + (i % 2) * 0.001, t: T0 + i * 1000 }));
    const out = prepareRoute([zig]);
    expect(routePointCount(out)).toBeLessThanOrEqual(MAX_ROUTE_POINTS + 1);
    expect(out[0]![0]).toEqual(zig[0]);
    expect(out[0]!.at(-1)).toEqual(zig.at(-1));
  });

  it('simplifies a long segment without recursion limits', () => {
    const many = Array.from({ length: 100_000 }, (_, i) => ({ lat: 13 + i * 1e-6, lon: 80, t: T0 + i }));
    expect(simplifySegment(many)).toHaveLength(2);
  });
});

it('haversine: 0.001° of latitude is ~111 m', () => {
  expect(haversineM({ lat: 13, lon: 80 }, { lat: 13.001, lon: 80 })).toBeCloseTo(111.2, 0);
});
