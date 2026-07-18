import FitParser from 'fit-file-parser';
import type { RawTrack } from './types';

/**
 * Parse a FIT activity file into a RawTrack. Records without GPS position
 * (indoor stretches, tunnels, dropouts) are skipped.
 */
export async function parseFit(
  content: ArrayBuffer,
  fallbackName: string,
): Promise<RawTrack> {
  const parser = new FitParser({
    force: true,
    mode: 'list',
    lengthUnit: 'm',
    speedUnit: 'm/s',
  });
  const data = await parser.parseAsync(content);

  const points: [number, number][] = [];
  let startTime: number | null = null;

  for (const rec of data.records ?? []) {
    const lat = rec.position_lat;
    const lon = rec.position_long;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    if (startTime == null && rec.timestamp != null) {
      const t = Date.parse(String(rec.timestamp));
      if (Number.isFinite(t)) startTime = t;
    }
    points.push([lon, lat]);
  }

  if (startTime == null) {
    const sessionStart = data.sessions?.[0]?.start_time;
    if (sessionStart != null) {
      const t = Date.parse(String(sessionStart));
      if (Number.isFinite(t)) startTime = t;
    }
  }

  return { name: fallbackName, startTime, points };
}
