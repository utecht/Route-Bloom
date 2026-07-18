# Route Bloom — animated map of long training rides

Build a browser-based animation that shows all of my long training rides (>60 mi)
radiating outward simultaneously from my home on Whidbey Island across the
Seattle/Puget Sound area, then export it as high-quality video for use in a
cycling video edit.

## Stack
- Vite + TypeScript, no backend
- deck.gl `TripsLayer` for the animated routes
- MapLibre GL basemap (CARTO Dark Matter or similar dark style) via deck.gl's
  MapView interleaved/overlaid rendering
- ffmpeg (invoked separately) to assemble exported PNG frames into video

## Data pipeline
- Input: a `data/rides/` folder of GPX and/or FIT files (I'll drop these in;
  assume a mix of both). Parse GPX with a lightweight parser; parse FIT with
  a suitable library (e.g. fit-file-parser or the Garmin FIT SDK for JS).
- Normalize each ride to `[lon, lat, t]` where `t` is 0→1 by **cumulative
  distance**, not elapsed time, so every route draws at the same visual speed
  regardless of ride pace. All rides share one global clock so they bloom
  outward together.
- **Privacy trim**: config option to drop the first/last N meters of every
  ride (default 300 m) so the exact house location isn't shown. The "origin"
  marker should use a configurable coordinate, not the raw track start.

## Visuals
- Dark basemap, routes drawn with `TripsLayer`: bright animated head with a
  short glow/comet trail, and the already-drawn portion persisting at reduced
  opacity for the full run (cumulative bloom effect, not disappearing trails —
  use a second static/partial layer or a very large trailLength).
- Color: routes on a subtle ramp (by ride date or distance), configurable.
- A soft pulsing marker at the origin point.
- Fixed camera framing defined in config (center, zoom, bearing, pitch) so
  output is reproducible; no user-driven camera movement during playback.
- Ease-out at the end and hold the final frame for a configurable duration.

## Controls & export
- Dev controls (hidden during export): play/pause, scrub, playback speed.
- Two export modes:
  1. Quick: `canvas.captureStream()` + MediaRecorder → webm, for previews.
  2. Final: deterministic frame stepping — advance the global clock a fixed
     dt per frame, render, capture PNG per frame at a configured resolution
     (target 3840×2160 @ 60fps; render into an offscreen-sized canvas
     independent of window size), download/save frames, and print the exact
     ffmpeg command to assemble them.
- All tunables in one `config.ts`: origin coords, trim distance, duration,
  resolution, fps, colors, camera, hold time.

## Notes
- deck.gl and MapLibre must render with `preserveDrawingBuffer` (or use
  deck.gl's onAfterRender capture path) so canvas capture works.
- Keep sim/render separation clean: ride parsing + normalization is pure data
  code with unit tests; rendering consumes the normalized structures.
- Start by making the animation work with 2–3 sample rides before wiring the
  full pipeline.
