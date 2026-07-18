# Route Bloom

Animated map of long training rides radiating outward from home across the
Puget Sound area, exportable as high-quality video frames for a cycling edit.

Built with Vite + TypeScript, deck.gl `TripsLayer`, and a MapLibre GL dark
basemap (CARTO Dark Matter). No backend.

## Usage

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests for the data pipeline
npm run typecheck
```

Drop `.fit` and/or `.gpx` files into `data/rides/`. Rides shorter than
`minRideMiles` (default 60) are skipped. Everything else is parsed, privacy
trimmed, thinned, and animated automatically on reload.

## Config

Every tunable lives in [`src/config.ts`](src/config.ts): origin, trim
distance, duration/hold, easing, colors, camera, export resolution/fps.

Notable options:

- **Privacy trim** — `trimStartMeters` / `trimEndMeters` (default 300 m) cut
  the ends of every track so the exact house location never renders. The
  origin marker uses `origin` from config; `'auto'` places it at the centroid
  of the *trimmed* ride starts, never a raw track start, and `'none'` hides
  the marker entirely.
- **`timeMode`** — `'normalized'`: every ride draws 0→1 over its own length,
  so all rides finish together. `'uniformSpeed'`: all heads travel at the
  same ground speed and shorter rides finish earlier.
- **Camera** — `camera.zoom` is defined at export resolution (3840 px wide);
  the preview automatically offsets zoom so framing is WYSIWYG. Use the
  `📋 camera` button after panning to copy the current framing as config JSON,
  and `🎯 reset` to jump back to the configured camera.

## Dev controls

Play/pause (`space`), scrub, playback speed — hidden while exporting.

## Export

1. **⏺ webm** — quick preview: records the live canvas in real time with
   `MediaRecorder` and downloads `route_bloom_preview.webm`. `esc` stops early.
2. **🎞 frames** — final quality: deterministic frame stepping. Advances the
   global clock a fixed `1/fps` per frame, renders at exactly
   `export.width × export.height` (default 3840×2160), and writes numbered
   PNGs into a folder you pick (File System Access API — Chrome). When done it
   shows the exact ffmpeg command, e.g.:

```sh
ffmpeg -framerate 60 -i frame_%06d.png -c:v libx264 -preset slow -crf 14 \
  -pix_fmt yuv420p -movflags +faststart route_bloom.mp4
# or ProRes for the edit timeline:
ffmpeg -framerate 60 -i frame_%06d.png -c:v prores_ks -profile:v 3 \
  -pix_fmt yuv422p10le route_bloom_prores.mov
```

A 34 s timeline at 60 fps is ~2040 frames; expect the export to take several
minutes and tens of GB of PNGs.

## Attribution

The basemap is © [CARTO](https://carto.com/attributions) ©
[OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The
on-screen attribution is DOM, not canvas, so it won't appear in exported
video — credit CARTO/OSM in the video description or end card.

## Architecture

- `src/data/` — pure, unit-tested pipeline: GPX/FIT parsing →
  `[lon, lat]` tracks → trim → thin → cumulative-distance
  parameterization (`normalize.ts` has no rendering or I/O).
- `src/render/` — MapLibre + interleaved deck.gl overlay (`map.ts`), layer
  stack per frame (`layers.ts`), pure animation clock (`clock.ts`).
- `src/export/` — WebM recorder and deterministic PNG frame exporter.
- `src/ui/` — dev control panel.
