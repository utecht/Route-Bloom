/**
 * All tunables for Route Bloom in one place.
 */

export type TimeMode =
  /** Every ride's t runs 0→1 over its own length: all rides finish together. */
  | 'normalized'
  /** t is distance / longest ride: all heads move at the same ground speed,
   *  shorter rides finish earlier. */
  | 'uniformSpeed';

export type EasingKind = 'linear' | 'easeOutCubic' | 'linearThenEase';

export interface Config {
  // ---- data pipeline ----------------------------------------------------
  /** Only include rides at least this long (miles), measured before trimming. */
  minRideMiles: number;
  /** Privacy trim: drop this many meters from the start of every ride. */
  trimStartMeters: number;
  /** Privacy trim: drop this many meters from the end of every ride. */
  trimEndMeters: number;
  /** Drop intermediate points closer than this along-track spacing (meters).
   *  Keeps geometry crisp while cutting 20k-point rides down to ~2k. */
  minPointSpacingMeters: number;
  /** How the shared clock maps to per-ride progress. */
  timeMode: TimeMode;

  // ---- origin marker ----------------------------------------------------
  /** [lon, lat] for the pulsing origin marker, 'auto' to use the centroid
   *  of the (already privacy-trimmed) ride start points, or 'none' to hide
   *  the marker entirely. Never the raw track start. */
  origin: [number, number] | 'auto' | 'none';
  originColor: [number, number, number];
  /** Base radius of the origin marker, in pixels. */
  originRadiusPx: number;
  /** Pulses per second. */
  originPulseHz: number;

  // ---- animation --------------------------------------------------------
  /** Seconds for the bloom to run from t=0 to t=1 (before easing). */
  durationSeconds: number;
  /** Seconds to hold the completed frame at the end (origin keeps pulsing). */
  holdSeconds: number;
  easing: EasingKind;
  /** For 'linearThenEase': fraction of the timeline that plays linearly
   *  before decelerating into the finish. */
  easeStart: number;

  // ---- visuals ----------------------------------------------------------
  /** MapLibre style URL for the dark basemap. */
  basemapStyle: string;
  /** Draw routes beneath the basemap's text labels. */
  drawUnderLabels: boolean;
  /** Color ramp endpoints (RGB 0-255); each ride gets a color between them. */
  colorRampFrom: [number, number, number];
  colorRampTo: [number, number, number];
  /** Order rides along the ramp by ride date or by ride distance. */
  colorBy: 'date' | 'distance';
  /** Persisted (already-drawn) portion: width in px and opacity 0-1. */
  trailWidthPx: number;
  trailOpacity: number;
  /** Bright animated head: width in px and comet-tail length in t units. */
  headWidthPx: number;
  headTrailLength: number;
  /** Glowing dot at each ride head, in px. */
  headGlowRadiusPx: number;

  // ---- camera (fixed framing; zoom is defined at export resolution) ------
  camera: {
    center: [number, number];
    zoom: number;
    bearing: number;
    pitch: number;
  };

  // ---- export ------------------------------------------------------------
  export: {
    width: number;
    height: number;
    fps: number;
    /** Filename prefix for PNG frames: <prefix>000001.png … */
    framePrefix: string;
    /** Bitrate for the quick WebM preview capture. */
    webmMbps: number;
  };
}

export const config: Config = {
  minRideMiles: 60,
  trimStartMeters: 300,
  trimEndMeters: 300,
  minPointSpacingMeters: 12,
  timeMode: 'uniformSpeed',

  origin: 'none',
  originColor: [255, 235, 190],
  originRadiusPx: 7,
  originPulseHz: 0.5,

  durationSeconds: 30,
  holdSeconds: 4,
  easing: 'linearThenEase',
  easeStart: 0.72,

  basemapStyle: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  drawUnderLabels: true,
  colorRampFrom: [34, 211, 238], // cyan
  colorRampTo: [244, 114, 182], // pink
  colorBy: 'date',
  trailWidthPx: 2.2,
  trailOpacity: 0.55,
  headWidthPx: 4,
  headTrailLength: 0.05,
  headGlowRadiusPx: 9,

  camera: {
    // Puget Sound framing: Whidbey Island upper middle, Seattle lower right.
    center: [-122.40247, 47.81512],
    zoom: 9.3131,
    bearing: 0,
    pitch: 0,
  },

  export: {
    width: 3840,
    height: 2160,
    fps: 60,
    framePrefix: 'frame_',
    webmMbps: 40,
  },
};
