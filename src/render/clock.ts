import type { Config, EasingKind } from '../config';

/**
 * Maps wall/frame time to the global animation clock. Pure — the same
 * inputs always produce the same output, which is what makes deterministic
 * frame export possible.
 */

export function makeEasing(kind: EasingKind, easeStart: number): (u: number) => number {
  switch (kind) {
    case 'linear':
      return (u) => u;
    case 'easeOutCubic':
      return (u) => 1 - Math.pow(1 - u, 3);
    case 'linearThenEase': {
      // Linear until easeStart, then a smooth deceleration into 1 with a
      // continuous first derivative at the joint.
      const s = Math.min(Math.max(easeStart, 0), 0.999);
      // Linear slope k chosen so the eased tail still covers the remaining
      // distance: linear part covers k*s, quadratic tail covers k*(1-s)/2.
      const k = 2 / (2 * s + (1 - s) * 2 - (1 - s)); // = 2 / (1 + s)
      return (u) => {
        u = Math.min(Math.max(u, 0), 1);
        if (u <= s) return k * u;
        const v = (u - s) / (1 - s); // 0→1 across the tail
        return k * s + k * (1 - s) * (v - (v * v) / 2);
      };
    }
  }
}

export interface ClockState {
  /** Animation clock 0→1 fed to TripsLayer.currentTime. */
  t: number;
  /** Raw timeline position 0→1 including the hold (for scrubbers/progress). */
  timelinePos: number;
  /** True once duration+hold has fully elapsed. */
  finished: boolean;
}

/** Compute the clock for a given elapsed wall-clock time in seconds. */
export function clockAt(cfg: Config, elapsedSeconds: number): ClockState {
  const ease = makeEasing(cfg.easing, cfg.easeStart);
  const total = cfg.durationSeconds + cfg.holdSeconds;
  const clamped = Math.min(Math.max(elapsedSeconds, 0), total);
  const u = Math.min(clamped / cfg.durationSeconds, 1);
  return {
    t: ease(u),
    timelinePos: total > 0 ? clamped / total : 1,
    finished: elapsedSeconds >= total,
  };
}

/** Total frame count for a full export run. */
export function totalFrames(cfg: Config): number {
  return Math.ceil((cfg.durationSeconds + cfg.holdSeconds) * cfg.export.fps);
}
