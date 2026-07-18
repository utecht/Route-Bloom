import { XMLParser } from 'fast-xml-parser';
import type { RawTrack } from './types';

/**
 * Minimal GPX parser: concatenates every <trkseg> of every <trk> into one
 * point list. Coordinates come from trkpt attributes; time from <time>.
 */
export function parseGpx(xml: string, fallbackName: string): RawTrack {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    isArray: (name) => name === 'trk' || name === 'trkseg' || name === 'trkpt',
  });
  const doc = parser.parse(xml);
  const gpx = doc?.gpx;
  if (!gpx) throw new Error('not a GPX document');

  const points: [number, number][] = [];
  let startTime: number | null = null;
  let name: string | null = null;

  for (const trk of gpx.trk ?? []) {
    if (name == null && typeof trk.name === 'string') name = trk.name;
    for (const seg of trk.trkseg ?? []) {
      for (const pt of seg.trkpt ?? []) {
        const lon = Number(pt['@_lon']);
        const lat = Number(pt['@_lat']);
        if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
        if (startTime == null && pt.time != null) {
          const t = Date.parse(String(pt.time));
          if (Number.isFinite(t)) startTime = t;
        }
        points.push([lon, lat]);
      }
    }
  }

  return { name: name ?? fallbackName, startTime, points };
}
