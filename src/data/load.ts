import type { Config } from '../config';
import { parseFit } from './fit';
import { parseGpx } from './gpx';
import type { RawTrack, Ride } from './types';
import {
  boundsOf,
  centroid,
  cumulativeDistances,
  buildTimestamps,
  lerpColor,
  simplifyBySpacing,
  trimTrack,
} from './normalize';

const METERS_PER_MILE = 1609.344;

// Vite turns every ride file into an asset URL at build time.
const rideFiles = import.meta.glob('/data/rides/*.{fit,FIT,gpx,GPX}', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function baseName(path: string): string {
  return path.split('/').pop()!.replace(/\.[^.]+$/, '');
}

async function loadRawTrack(path: string, url: string): Promise<RawTrack> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`fetch failed: ${path} (${res.status})`);
  if (/\.fit$/i.test(path)) {
    return parseFit(await res.arrayBuffer(), baseName(path));
  }
  return parseGpx(await res.text(), baseName(path));
}

export interface LoadResult {
  rides: Ride[];
  /** Rides that parsed but were under the length threshold, for logging. */
  skipped: { name: string; miles: number }[];
  /** Marker position, or null when config.origin is 'none'. */
  origin: [number, number] | null;
  bounds: [[number, number], [number, number]];
}

/** Load, parse, filter, trim, simplify and time-parameterize every ride. */
export async function loadRides(
  cfg: Config,
  onProgress?: (done: number, total: number) => void,
): Promise<LoadResult> {
  const entries = Object.entries(rideFiles);
  if (entries.length === 0) {
    throw new Error('No ride files found in data/rides/ (.fit or .gpx)');
  }

  let done = 0;
  const raws = await Promise.all(
    entries.map(async ([path, url]) => {
      const raw = await loadRawTrack(path, url);
      onProgress?.(++done, entries.length);
      return raw;
    }),
  );

  const skipped: { name: string; miles: number }[] = [];
  const prepared: Omit<Ride, 'timestamps' | 'color'>[] = [];

  for (const raw of raws) {
    if (raw.points.length < 2) {
      skipped.push({ name: raw.name, miles: 0 });
      continue;
    }
    const fullCum = cumulativeDistances(raw.points);
    const fullDistanceM = fullCum[fullCum.length - 1];
    const miles = fullDistanceM / METERS_PER_MILE;
    if (miles < cfg.minRideMiles) {
      skipped.push({ name: raw.name, miles });
      continue;
    }

    const trimmed = trimTrack(raw.points, cfg.trimStartMeters, cfg.trimEndMeters);
    if (trimmed.length < 2) {
      skipped.push({ name: raw.name, miles });
      continue;
    }
    const path = simplifyBySpacing(trimmed, cfg.minPointSpacingMeters);
    const cumDistM = cumulativeDistances(path);

    prepared.push({
      name: raw.name,
      startTime: raw.startTime,
      distanceM: cumDistM[cumDistM.length - 1],
      fullDistanceM,
      path,
      cumDistM,
    });
  }

  if (prepared.length === 0) {
    throw new Error(
      `All ${raws.length} rides were under ${cfg.minRideMiles} mi or unparseable`,
    );
  }

  const globalMaxM = Math.max(...prepared.map((r) => r.distanceM));

  // Rank rides for the color ramp.
  const rampKey = (r: (typeof prepared)[number]) =>
    cfg.colorBy === 'date' ? (r.startTime ?? 0) : r.distanceM;
  const ranked = [...prepared].sort((a, b) => rampKey(a) - rampKey(b));
  const rampIndex = new Map(ranked.map((r, i) => [r, i]));

  const rides: Ride[] = prepared.map((r) => ({
    ...r,
    timestamps: buildTimestamps(r.cumDistM, cfg.timeMode, globalMaxM),
    color: lerpColor(
      cfg.colorRampFrom,
      cfg.colorRampTo,
      prepared.length > 1 ? rampIndex.get(r)! / (prepared.length - 1) : 0.5,
    ),
  }));

  const origin =
    cfg.origin === 'none'
      ? null
      : cfg.origin === 'auto'
        ? centroid(rides.map((r) => r.path[0]))
        : cfg.origin;

  return { rides, skipped, origin, bounds: boundsOf(rides.map((r) => r.path)) };
}
