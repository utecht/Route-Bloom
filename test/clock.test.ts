import { describe, expect, it } from 'vitest';
import { clockAt, makeEasing, totalFrames } from '../src/render/clock';
import { config, type Config } from '../src/config';

const cfg: Config = {
  ...config,
  durationSeconds: 30,
  holdSeconds: 4,
  easing: 'linearThenEase',
  easeStart: 0.72,
};

describe('makeEasing', () => {
  it('linear is identity', () => {
    const f = makeEasing('linear', 0);
    expect(f(0.3)).toBeCloseTo(0.3);
  });

  it('easeOutCubic hits both endpoints and decelerates', () => {
    const f = makeEasing('easeOutCubic', 0);
    expect(f(0)).toBe(0);
    expect(f(1)).toBeCloseTo(1);
    expect(f(0.5)).toBeGreaterThan(0.5);
  });

  it('linearThenEase is linear before the joint, smooth after, and lands on 1', () => {
    const s = 0.72;
    const f = makeEasing('linearThenEase', s);
    expect(f(0)).toBe(0);
    expect(f(1)).toBeCloseTo(1);
    // Linear section: constant slope.
    const k = f(0.1) / 0.1;
    expect(f(0.5) / 0.5).toBeCloseTo(k);
    // Continuous at the joint.
    expect(f(s + 1e-6) - f(s - 1e-6)).toBeLessThan(1e-4);
    // Monotonically increasing throughout.
    let prev = -1;
    for (let u = 0; u <= 1.0001; u += 0.01) {
      const v = f(u);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });
});

describe('clockAt', () => {
  it('starts at t=0 and reaches exactly t=1 at the end of the duration', () => {
    expect(clockAt(cfg, 0).t).toBe(0);
    expect(clockAt(cfg, 30).t).toBeCloseTo(1);
  });

  it('holds t=1 during the hold period and reports finished at the end', () => {
    const during = clockAt(cfg, 32);
    expect(during.t).toBeCloseTo(1);
    expect(during.finished).toBe(false);
    expect(clockAt(cfg, 34).finished).toBe(true);
  });

  it('timelinePos covers duration + hold', () => {
    expect(clockAt(cfg, 17).timelinePos).toBeCloseTo(0.5);
  });

  it('is deterministic (same input → same output)', () => {
    expect(clockAt(cfg, 12.345)).toEqual(clockAt(cfg, 12.345));
  });
});

describe('totalFrames', () => {
  it('covers duration + hold at export fps', () => {
    expect(totalFrames({ ...cfg, export: { ...cfg.export, fps: 60 } })).toBe(
      (30 + 4) * 60,
    );
  });
});
