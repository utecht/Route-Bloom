/** A parsed-but-unprocessed track from a GPX or FIT file. */
export interface RawTrack {
  name: string;
  /** Epoch ms of the first trackpoint, if the file had timestamps. */
  startTime: number | null;
  /** [lon, lat] pairs in recording order. */
  points: [number, number][];
}

/** A ride ready for rendering: trimmed, simplified, distance-parameterized. */
export interface Ride {
  name: string;
  startTime: number | null;
  /** Total along-track distance in meters, after trimming. */
  distanceM: number;
  /** Untrimmed distance in meters (used for the length filter). */
  fullDistanceM: number;
  path: [number, number][];
  /** Cumulative along-track distance in meters, one entry per path point. */
  cumDistM: number[];
  /** Animation time 0→1 per point (meaning depends on config.timeMode). */
  timestamps: number[];
  /** RGB 0-255 assigned from the color ramp. */
  color: [number, number, number];
}
