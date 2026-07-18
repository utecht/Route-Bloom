/**
 * Pure geometry + normalization code. No rendering, no I/O — unit tested.
 */

export type LonLat = [number, number];

const EARTH_RADIUS_M = 6_371_008.8;
const DEG = Math.PI / 180;

/** Great-circle distance in meters between two [lon, lat] points. */
export function haversineM(a: LonLat, b: LonLat): number {
  const dLat = (b[1] - a[1]) * DEG;
  const dLon = (b[0] - a[0]) * DEG;
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat + Math.cos(a[1] * DEG) * Math.cos(b[1] * DEG) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Cumulative along-track distance in meters, starting at 0. */
export function cumulativeDistances(points: LonLat[]): number[] {
  const out = new Array<number>(points.length);
  let acc = 0;
  for (let i = 0; i < points.length; i++) {
    if (i > 0) acc += haversineM(points[i - 1], points[i]);
    out[i] = acc;
  }
  return out;
}

function lerpPoint(a: LonLat, b: LonLat, f: number): LonLat {
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

/**
 * Cut `startM` meters off the start and `endM` off the end, measured along
 * the track. The cut points are interpolated exactly, so the trimmed track
 * begins/ends precisely at the requested distances. Returns [] if the track
 * is shorter than the combined trim.
 */
export function trimTrack(points: LonLat[], startM: number, endM: number): LonLat[] {
  if (points.length < 2) return [];
  const cum = cumulativeDistances(points);
  const total = cum[cum.length - 1];
  const from = Math.max(0, startM);
  const to = total - Math.max(0, endM);
  if (to - from <= 0) return [];

  const out: LonLat[] = [];
  for (let i = 0; i < points.length; i++) {
    if (cum[i] <= from) {
      // Interpolate the exact entry point on the segment that crosses `from`.
      if (i + 1 < points.length && cum[i + 1] > from) {
        const f = (from - cum[i]) / (cum[i + 1] - cum[i]);
        out.push(lerpPoint(points[i], points[i + 1], f));
      }
      continue;
    }
    if (cum[i] >= to) {
      // Interpolate the exact exit point, then stop.
      const f = (to - cum[i - 1]) / (cum[i] - cum[i - 1]);
      out.push(lerpPoint(points[i - 1], points[i], f));
      break;
    }
    out.push(points[i]);
  }
  return out.length >= 2 ? out : [];
}

/**
 * Thin a track by dropping points closer than `minSpacingM` along-track to
 * the previously kept point. First and last points are always kept.
 */
export function simplifyBySpacing(points: LonLat[], minSpacingM: number): LonLat[] {
  if (points.length <= 2 || minSpacingM <= 0) return points.slice();
  const out: LonLat[] = [points[0]];
  let sinceKept = 0;
  for (let i = 1; i < points.length - 1; i++) {
    sinceKept += haversineM(points[i - 1], points[i]);
    if (sinceKept >= minSpacingM) {
      out.push(points[i]);
      sinceKept = 0;
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Map cumulative distances to animation time.
 *  - 'normalized': t = d / rideTotal (every ride spans 0→1).
 *  - 'uniformSpeed': t = d / globalMax (heads share one ground speed).
 */
export function buildTimestamps(
  cumDistM: number[],
  mode: 'normalized' | 'uniformSpeed',
  globalMaxM: number,
): number[] {
  const total = cumDistM[cumDistM.length - 1];
  const denom = mode === 'normalized' ? total : globalMaxM;
  if (!(denom > 0)) return cumDistM.map(() => 0);
  return cumDistM.map((d) => d / denom);
}

/**
 * Interpolated position along a path at animation time t, or null once the
 * ride has finished (t past its last timestamp we clamp to the end; before
 * the start we clamp to the start).
 */
export function pointAtT(
  path: LonLat[],
  timestamps: number[],
  t: number,
): LonLat | null {
  const n = path.length;
  if (n === 0) return null;
  if (t <= timestamps[0]) return path[0];
  if (t >= timestamps[n - 1]) return null; // finished — no head to draw
  // Binary search for the segment containing t.
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (timestamps[mid] <= t) lo = mid;
    else hi = mid;
  }
  const span = timestamps[hi] - timestamps[lo];
  const f = span > 0 ? (t - timestamps[lo]) / span : 0;
  return lerpPoint(path[lo], path[hi], f);
}

/** Mean of a set of [lon, lat] points (fine at city scale). */
export function centroid(points: LonLat[]): LonLat {
  let lon = 0;
  let lat = 0;
  for (const p of points) {
    lon += p[0];
    lat += p[1];
  }
  return [lon / points.length, lat / points.length];
}

/** Bounding box [[minLon, minLat], [maxLon, maxLat]] over many paths. */
export function boundsOf(paths: LonLat[][]): [LonLat, LonLat] {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const path of paths) {
    for (const [lon, lat] of path) {
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
    }
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

/** Linear interpolation between two RGB colors, f in 0→1. */
export function lerpColor(
  a: [number, number, number],
  b: [number, number, number],
  f: number,
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}
