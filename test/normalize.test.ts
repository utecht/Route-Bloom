import { describe, expect, it } from 'vitest';
import {
  buildTimestamps,
  centroid,
  cumulativeDistances,
  haversineM,
  lerpColor,
  pointAtT,
  simplifyBySpacing,
  trimTrack,
  type LonLat,
} from '../src/data/normalize';

/** Straight east-west line on the equator; 0.001° lon ≈ 111.2 m. */
function line(nPoints: number, stepDeg = 0.001): LonLat[] {
  return Array.from({ length: nPoints }, (_, i) => [i * stepDeg, 0] as LonLat);
}

const STEP_M = haversineM([0, 0], [0.001, 0]);

describe('haversineM', () => {
  it('measures 1° of longitude at the equator as ~111.2 km', () => {
    expect(haversineM([0, 0], [1, 0])).toBeCloseTo(111_195, -3);
  });
  it('is zero for identical points', () => {
    expect(haversineM([-122.4, 47.9], [-122.4, 47.9])).toBe(0);
  });
});

describe('cumulativeDistances', () => {
  it('starts at 0 and grows monotonically', () => {
    const cum = cumulativeDistances(line(5));
    expect(cum[0]).toBe(0);
    for (let i = 1; i < cum.length; i++) expect(cum[i]).toBeGreaterThan(cum[i - 1]);
    expect(cum[4]).toBeCloseTo(4 * STEP_M, 3);
  });
});

describe('trimTrack', () => {
  // 21 points ≈ 2224 m total.
  const track = line(21);
  const total = 20 * STEP_M;

  it('cuts exactly N meters off each end (interpolated)', () => {
    const trimmed = trimTrack(track, 300, 300);
    const cum = cumulativeDistances(trimmed);
    expect(cum[cum.length - 1]).toBeCloseTo(total - 600, 0);
    // The new start sits exactly 300 m along the original track.
    expect(haversineM(track[0], trimmed[0])).toBeCloseTo(300, 0);
    expect(haversineM(track[20], trimmed[trimmed.length - 1])).toBeCloseTo(300, 0);
  });

  it('returns [] when the trims consume the whole track', () => {
    expect(trimTrack(track, 1500, 1500)).toEqual([]);
    expect(trimTrack(line(2, 0.0001), 300, 300)).toEqual([]);
  });

  it('is a no-op with zero trim', () => {
    expect(trimTrack(track, 0, 0)).toEqual(track);
  });
});

describe('simplifyBySpacing', () => {
  it('keeps endpoints and enforces minimum spacing', () => {
    const track = line(101); // ~11 km, points every ~111 m
    const simplified = simplifyBySpacing(track, 500);
    expect(simplified[0]).toEqual(track[0]);
    expect(simplified[simplified.length - 1]).toEqual(track[100]);
    expect(simplified.length).toBeLessThan(track.length / 3);
    const cum = cumulativeDistances(simplified);
    for (let i = 1; i < cum.length - 1; i++) {
      expect(cum[i] - cum[i - 1]).toBeGreaterThanOrEqual(500 - 1);
    }
  });

  it('leaves short tracks alone', () => {
    const two = line(2);
    expect(simplifyBySpacing(two, 500)).toEqual(two);
  });
});

describe('buildTimestamps', () => {
  const cum = [0, 250, 500, 1000];

  it('normalized mode spans 0→1 over the ride itself', () => {
    expect(buildTimestamps(cum, 'normalized', 4000)).toEqual([0, 0.25, 0.5, 1]);
  });

  it('uniformSpeed mode divides by the global max', () => {
    expect(buildTimestamps(cum, 'uniformSpeed', 4000)).toEqual([
      0, 0.0625, 0.125, 0.25,
    ]);
  });
});

describe('pointAtT', () => {
  const path: LonLat[] = [
    [0, 0],
    [1, 0],
    [1, 1],
  ];
  const ts = [0, 0.5, 1];

  it('interpolates within a segment', () => {
    const p = pointAtT(path, ts, 0.25)!;
    expect(p[0]).toBeCloseTo(0.5);
    expect(p[1]).toBeCloseTo(0);
  });

  it('clamps to the start before t0 and hides the head after the end', () => {
    expect(pointAtT(path, ts, -1)).toEqual([0, 0]);
    expect(pointAtT(path, ts, 1)).toBeNull();
    expect(pointAtT(path, ts, 2)).toBeNull();
  });
});

describe('helpers', () => {
  it('centroid averages points', () => {
    expect(centroid([[0, 0], [2, 4]])).toEqual([1, 2]);
  });

  it('lerpColor blends endpoints', () => {
    expect(lerpColor([0, 0, 0], [100, 200, 50], 0.5)).toEqual([50, 100, 25]);
    expect(lerpColor([10, 20, 30], [200, 100, 0], 0)).toEqual([10, 20, 30]);
    expect(lerpColor([10, 20, 30], [200, 100, 0], 1)).toEqual([200, 100, 0]);
  });
});
