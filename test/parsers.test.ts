import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseGpx } from '../src/data/gpx';
import { parseFit } from '../src/data/fit';

describe('parseGpx', () => {
  const sample = `<?xml version="1.0"?>
<gpx version="1.1" creator="test">
  <trk><name>Morning Ride</name>
    <trkseg>
      <trkpt lat="47.9" lon="-122.4"><time>2026-05-01T14:00:00Z</time></trkpt>
      <trkpt lat="47.91" lon="-122.41"><time>2026-05-01T14:00:05Z</time></trkpt>
    </trkseg>
    <trkseg>
      <trkpt lat="47.92" lon="-122.42"/>
    </trkseg>
  </trk>
</gpx>`;

  it('extracts name, start time and points across segments', () => {
    const track = parseGpx(sample, 'fallback');
    expect(track.name).toBe('Morning Ride');
    expect(track.startTime).toBe(Date.parse('2026-05-01T14:00:00Z'));
    expect(track.points).toEqual([
      [-122.4, 47.9],
      [-122.41, 47.91],
      [-122.42, 47.92],
    ]);
  });

  it('uses the fallback name when the track is unnamed', () => {
    const track = parseGpx(sample.replace('<name>Morning Ride</name>', ''), 'fb');
    expect(track.name).toBe('fb');
  });

  it('throws on non-GPX input', () => {
    expect(() => parseGpx('<html></html>', 'x')).toThrow();
  });
});

// Integration check against real ride files, skipped if none are present
// (data/ is gitignored).
const ridesDir = path.resolve(__dirname, '../data/rides');
const fitFiles = fs.existsSync(ridesDir)
  ? fs.readdirSync(ridesDir).filter((f) => /\.fit$/i.test(f))
  : [];

describe.skipIf(fitFiles.length === 0)('parseFit (real files)', () => {
  it('parses a real ride into Puget Sound-area coordinates', async () => {
    const buf = fs.readFileSync(path.join(ridesDir, fitFiles[0]));
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const track = await parseFit(ab as ArrayBuffer, 'ride');
    expect(track.points.length).toBeGreaterThan(100);
    expect(track.startTime).not.toBeNull();
    for (const [lon, lat] of [track.points[0], track.points.at(-1)!]) {
      expect(lon).toBeGreaterThan(-124);
      expect(lon).toBeLessThan(-121);
      expect(lat).toBeGreaterThan(45);
      expect(lat).toBeLessThan(49);
    }
  });
});
