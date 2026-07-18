import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import type { Layer } from '@deck.gl/core';
import type { Config } from '../config';

/**
 * The camera zoom in config is defined at export resolution. When the canvas
 * is some other CSS width, the same geographic framing needs a zoom offset of
 * log2(width / exportWidth) — this keeps the preview WYSIWYG with the export.
 */
function zoomFor(cfg: Config, cssWidth: number): number {
  return cfg.camera.zoom + Math.log2(cssWidth / cfg.export.width);
}

export interface Scene {
  map: maplibregl.Map;
  overlay: MapboxOverlay;
  container: HTMLElement;
  setLayers(layers: Layer[]): void;
  /** First symbol (label) layer of the basemap style, if any. */
  labelLayerId: string | undefined;
  /** Re-apply the configured camera for the current canvas width. */
  resetCamera(): void;
  /** Current camera expressed at export resolution (paste into config.ts). */
  cameraAtExportZoom(): Config['camera'];
  /** Size the canvas to exactly cfg.export.width×height physical pixels. */
  enterExportMode(): Promise<void>;
  exitExportMode(): void;
  /** Fit the preview into the window at the export aspect ratio. */
  fitPreviewToWindow(): void;
  /** Resolves after the next completed, fully-loaded render. */
  whenIdle(): Promise<void>;
}

function previewCssSize(cfg: Config): { w: number; h: number } {
  const aspect = cfg.export.width / cfg.export.height;
  const margin = 0.98;
  let w = window.innerWidth * margin;
  let h = w / aspect;
  if (h > window.innerHeight * margin) {
    h = window.innerHeight * margin;
    w = h * aspect;
  }
  return { w: Math.round(w), h: Math.round(h) };
}

export async function createScene(container: HTMLElement, cfg: Config): Promise<Scene> {
  // The container must have its real size before the map is created — MapLibre
  // reads it once at construction and won't finish loading at 0×0.
  const initial = previewCssSize(cfg);
  container.style.width = `${initial.w}px`;
  container.style.height = `${initial.h}px`;

  const map = new maplibregl.Map({
    container,
    style: cfg.basemapStyle,
    center: cfg.camera.center,
    zoom: cfg.camera.zoom,
    bearing: cfg.camera.bearing,
    pitch: cfg.camera.pitch,
    attributionControl: { compact: true },
    // Required so canvas capture (toBlob / captureStream) sees the frame.
    canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
    // No tile/label fade-ins: keeps deterministic frame export deterministic.
    fadeDuration: 0,
  });

  await new Promise<void>((resolve, reject) => {
    map.once('load', () => resolve());
    map.once('error', (e) => reject(e.error ?? new Error('map failed to load')));
  });

  const labelLayerId = cfg.drawUnderLabels
    ? map.getStyle().layers?.find((l) => l.type === 'symbol')?.id
    : undefined;

  const overlay = new MapboxOverlay({ interleaved: true });
  map.addControl(overlay);

  const applyCamera = () => {
    const cssWidth = container.clientWidth;
    map.jumpTo({
      center: cfg.camera.center,
      zoom: zoomFor(cfg, cssWidth),
      bearing: cfg.camera.bearing,
      pitch: cfg.camera.pitch,
    });
  };

  const fitPreviewToWindow = () => {
    const { w, h } = previewCssSize(cfg);
    container.style.position = '';
    container.style.transform = '';
    container.style.width = `${w}px`;
    container.style.height = `${h}px`;
    map.setPixelRatio(window.devicePixelRatio);
    map.resize();
    applyCamera();
  };

  const whenIdle = () =>
    new Promise<void>((resolve) => {
      map.once('idle', () => resolve());
      map.triggerRepaint();
    });

  const scene: Scene = {
    map,
    overlay,
    container,
    labelLayerId,
    setLayers: (layers) => overlay.setProps({ layers }),
    resetCamera: applyCamera,
    cameraAtExportZoom: () => {
      const c = map.getCenter();
      return {
        center: [Number(c.lng.toFixed(5)), Number(c.lat.toFixed(5))],
        zoom: Number(
          (map.getZoom() - Math.log2(container.clientWidth / cfg.export.width)).toFixed(2),
        ),
        bearing: Number(map.getBearing().toFixed(1)),
        pitch: Number(map.getPitch().toFixed(1)),
      };
    },
    enterExportMode: async () => {
      const scale = Math.min(
        window.innerWidth / cfg.export.width,
        window.innerHeight / cfg.export.height,
      );
      container.style.position = 'absolute';
      container.style.left = '0';
      container.style.top = '0';
      container.style.width = `${cfg.export.width}px`;
      container.style.height = `${cfg.export.height}px`;
      container.style.transform = `scale(${scale})`;
      map.setPixelRatio(1); // canvas = exactly export.width × export.height
      map.resize();
      applyCamera();
      await whenIdle();
    },
    exitExportMode: () => {
      fitPreviewToWindow();
    },
    fitPreviewToWindow,
    whenIdle,
  };

  fitPreviewToWindow();
  return scene;
}
