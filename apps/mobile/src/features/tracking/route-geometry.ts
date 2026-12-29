/**
 * Pure layout for the route outline: fits GPS segments into a box (north up,
 * true proportions) and finds where each whole kilometre falls.
 */
import { haversineM } from '@thrumwell/db';

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface XY {
  x: number;
  y: number;
}

export interface RouteLayout {
  /** One polyline per moving stretch. */
  segments: XY[][];
  /** Pause gaps: from the end of one stretch to the start of the next. */
  gaps: [XY, XY][];
  start: XY;
  end: XY;
  /** Whole-kilometre markers along the moving distance. */
  kmMarkers: { km: number; at: XY }[];
  distanceM: number;
}

/** At most this many km labels; beyond it they're spaced 2, 5, 10… km apart. */
const MAX_KM_MARKERS = 10;

const kmStep = (totalKm: number) => [1, 2, 5, 10, 20, 50].find((s) => totalKm / s <= MAX_KM_MARKERS) ?? 100;

export function layoutRoute(route: readonly (readonly GeoPoint[])[], width: number, height: number, pad = 16): RouteLayout | null {
  const segs = route.filter((s) => s.length > 0);
  const all = segs.flat();
  if (all.length < 2 || width <= 0 || height <= 0) return null;

  // Local equirectangular projection: x scaled by cos(latitude) so shapes keep their proportions.
  const midLat = (Math.min(...all.map((p) => p.lat)) + Math.max(...all.map((p) => p.lat))) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const px = (p: GeoPoint) => p.lon * k;
  const py = (p: GeoPoint) => -p.lat; // north up
  const xs = all.map(px);
  const ys = all.map(py);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const innerW = Math.max(1, width - pad * 2);
  const innerH = Math.max(1, height - pad * 2);
  const scale = spanX === 0 && spanY === 0 ? 0 : Math.min(spanX ? innerW / spanX : Infinity, spanY ? innerH / spanY : Infinity);
  // Centre the drawing in the box.
  const offX = pad + (innerW - spanX * scale) / 2;
  const offY = pad + (innerH - spanY * scale) / 2;
  const toXY = (p: GeoPoint): XY => ({ x: offX + (px(p) - minX) * scale, y: offY + (py(p) - minY) * scale });

  const segments = segs.map((s) => s.map(toXY));
  const gaps: [XY, XY][] = [];
  for (let i = 1; i < segments.length; i++) gaps.push([segments[i - 1]!.at(-1)!, segments[i]![0]!]);

  // Distance is measured within stretches only, like the session's distance.
  let distanceM = 0;
  const cumulative: { from: GeoPoint; to: GeoPoint; startM: number; lengthM: number }[] = [];
  for (const s of segs) {
    for (let i = 1; i < s.length; i++) {
      const lengthM = haversineM(s[i - 1]!, s[i]!);
      cumulative.push({ from: s[i - 1]!, to: s[i]!, startM: distanceM, lengthM });
      distanceM += lengthM;
    }
  }
  const step = kmStep(distanceM / 1000);
  const kmMarkers: RouteLayout['kmMarkers'] = [];
  let j = 0;
  for (let km = step; km * 1000 < distanceM; km += step) {
    const target = km * 1000;
    while (j < cumulative.length - 1 && cumulative[j]!.startM + cumulative[j]!.lengthM < target) j++;
    const c = cumulative[j]!;
    const f = c.lengthM > 0 ? (target - c.startM) / c.lengthM : 0;
    kmMarkers.push({ km, at: toXY({ lat: c.from.lat + (c.to.lat - c.from.lat) * f, lon: c.from.lon + (c.to.lon - c.from.lon) * f }) });
  }

  return { segments, gaps, start: segments[0]![0]!, end: segments.at(-1)!.at(-1)!, kmMarkers, distanceM };
}
