import type { Layer } from '@deck.gl/core';
import { ScatterplotLayer } from '@deck.gl/layers';
import { TripsLayer } from '@deck.gl/geo-layers';
import type { Config } from '../config';
import type { Ride } from '../data/types';
import { pointAtT } from '../data/normalize';

export interface SceneState {
  /** Global animation clock 0→1. */
  t: number;
  /** Continuous seconds for the origin pulse (keeps running during hold). */
  pulseSeconds: number;
  /** Basemap layer to draw beneath (interleaved mode), e.g. first label layer. */
  beforeId?: string;
}

/**
 * Build the deck.gl layer stack for one frame.
 *
 * - "bloom" TripsLayer: fadeTrail off + huge trailLength, so everything the
 *   clock has passed persists at reduced opacity for the whole run.
 * - "head" TripsLayer: short fading trail = bright comet at the front.
 * - Scatterplot glow dots riding each head, and a pulsing origin marker.
 */
export function buildLayers(
  rides: Ride[],
  origin: [number, number] | null,
  cfg: Config,
  state: SceneState,
): Layer[] {
  const { t, pulseSeconds } = state;
  // Slot our layers beneath the basemap's labels when interleaved.
  const placement = state.beforeId ? { beforeId: state.beforeId } : {};

  const heads = rides
    .map((r) => ({
      ride: r,
      pos: pointAtT(r.path, r.timestamps, t),
    }))
    .filter((h): h is { ride: Ride; pos: [number, number] } => h.pos !== null);

  const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * cfg.originPulseHz * pulseSeconds);

  return [
    new TripsLayer<Ride>({
      ...placement,
      id: 'bloom',
      data: rides,
      getPath: (d) => d.path,
      getTimestamps: (d) => d.timestamps,
      getColor: (d) => d.color,
      currentTime: t,
      trailLength: Number.MAX_SAFE_INTEGER,
      fadeTrail: false,
      capRounded: true,
      jointRounded: true,
      widthUnits: 'pixels',
      getWidth: cfg.trailWidthPx,
      opacity: cfg.trailOpacity,
    }),
    new TripsLayer<Ride>({
      ...placement,
      id: 'head',
      data: rides,
      getPath: (d) => d.path,
      getTimestamps: (d) => d.timestamps,
      getColor: (d) => d.color,
      currentTime: t,
      trailLength: cfg.headTrailLength,
      fadeTrail: true,
      capRounded: true,
      jointRounded: true,
      widthUnits: 'pixels',
      getWidth: cfg.headWidthPx,
      opacity: 1,
      parameters: { blend: true, blendColorOperation: 'add' } as never,
    }),
    new ScatterplotLayer({
      ...placement,
      id: 'head-glow',
      data: heads,
      getPosition: (d: { pos: [number, number] }) => d.pos,
      getFillColor: (d: { ride: Ride }) => [...d.ride.color, 90] as [number, number, number, number],
      getRadius: cfg.headGlowRadiusPx,
      radiusUnits: 'pixels',
    }),
    new ScatterplotLayer({
      ...placement,
      id: 'head-core',
      data: heads,
      getPosition: (d: { pos: [number, number] }) => d.pos,
      getFillColor: [255, 255, 255, 235],
      getRadius: cfg.headWidthPx * 0.7,
      radiusUnits: 'pixels',
    }),
    ...(origin === null
      ? []
      : [
          new ScatterplotLayer({
            ...placement,
            id: 'origin-halo',
            data: [origin],
            getPosition: (d: [number, number]) => d,
            getFillColor: [...cfg.originColor, Math.round(40 + 60 * pulse)] as [
              number,
              number,
              number,
              number,
            ],
            getRadius: cfg.originRadiusPx * (1.6 + 1.1 * pulse),
            radiusUnits: 'pixels',
            updateTriggers: { getFillColor: pulse, getRadius: pulse },
          }),
          new ScatterplotLayer({
            ...placement,
            id: 'origin-core',
            data: [origin],
            getPosition: (d: [number, number]) => d,
            getFillColor: [...cfg.originColor, 255] as [number, number, number, number],
            getRadius: cfg.originRadiusPx * (0.9 + 0.15 * pulse),
            radiusUnits: 'pixels',
            updateTriggers: { getRadius: pulse },
          }),
        ]),
  ];
}
