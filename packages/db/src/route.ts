/**
 * GPS routes of tracked walks and runs: one row per workout, stored on the
 * device only. A route is a list of segments; a pause ends a segment, so the
 * gap isn't drawn as if it had been walked.
 *
 * Stored compactly as JSON: `[[[lat, lon, s], …], …]` with lat/lon rounded to
 * 5 decimals (~1 m) and `s` = whole seconds since the workout started.
 */

export interface RoutePoint {
  lat: number;
  lon: number;
  /** Epoch ms. */
  t: number;
}

export type Route = RoutePoint[][];

/** Points closer than this to the simplified line are dropped (metres). */
export const ROUTE_TOLERANCE_M = 3;
/** Upper bound after simplification; a very long day is thinned evenly beyond this. */
export const MAX_ROUTE_POINTS = 5000;

const EARTH_M = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

const validPoint = (p: RoutePoint | null | undefined): p is RoutePoint =>
  !!p &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lon) &&
  Number.isFinite(p.t) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lon) <= 180;

/** Perpendicular distance (m) from p to the segment a–b, on a local flat projection. */
function offsetM(p: RoutePoint, a: RoutePoint, b: RoutePoint): number {
  const k = Math.cos(rad((a.lat + b.lat) / 2));
  const x = (q: RoutePoint) => rad(q.lon) * k * EARTH_M;
  const y = (q: RoutePoint) => rad(q.lat) * EARTH_M;
  const [ax, ay, bx, by, px, py] = [x(a), y(a), x(b), y(b), x(p), y(p)];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
}

/** Douglas–Peucker, iterative (long runs must not overflow the stack). */
export function simplifySegment(points: readonly RoutePoint[], toleranceM = ROUTE_TOLERANCE_M): RoutePoint[] {
  if (points.length <= 2) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    let worst = -1;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = offsetM(points[i]!, points[from]!, points[to]!);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at !== -1 && worst > toleranceM) {
      keep[at] = 1;
      stack.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/** Clean, simplify and cap a route for storage. Empty segments and bad points are dropped. */
export function prepareRoute(route: Route): Route {
  let out = route
    .map((seg) => seg.filter(validPoint).sort((a, b) => a.t - b.t))
    .filter((seg) => seg.length > 0)
    .map((seg) => simplifySegment(seg));
  const total = out.reduce((n, seg) => n + seg.length, 0);
  if (total > MAX_ROUTE_POINTS) {
    // Keep every nth point but always each segment's ends.
    const step = Math.ceil(total / MAX_ROUTE_POINTS);
    out = out.map((seg) => seg.filter((_, i) => i === 0 || i === seg.length - 1 || i % step === 0));
  }
  return out;
}

export const routePointCount = (route: Route): number => route.reduce((n, seg) => n + seg.length, 0);

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

export function encodeRoute(route: Route, startedAt: number): string {
  return JSON.stringify(
    route.map((seg) => seg.map((p) => [round5(p.lat), round5(p.lon), Math.max(0, Math.round((p.t - startedAt) / 1000))])),
  );
}

/** Never throws: a damaged value (e.g. from an edited backup) reads as no route. */
export function decodeRoute(json: string, startedAt: number): Route {
  try {
    const raw: unknown = JSON.parse(json);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(Array.isArray)
      .map((seg: unknown[]) =>
        seg
          .filter((p): p is [number, number, number] => Array.isArray(p) && p.length >= 3)
          .map(([lat, lon, s]) => ({ lat, lon, t: startedAt + s * 1000 }))
          .filter(validPoint),
      )
      .filter((seg) => seg.length > 0);
  } catch {
    return [];
  }
}

/** Great-circle distance in metres. */
export function haversineM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
