import { config } from './config';
import { loadRides } from './data/load';
import { clockAt } from './render/clock';
import { buildLayers } from './render/layers';
import { createScene } from './render/map';
import { exportPngFrames, ffmpegCommand } from './export/frames';
import { startWebmRecording, type WebmRecorder } from './export/webm';
import { createControls } from './ui/controls';

const METERS_PER_MILE = 1609.344;

async function main() {
  const cfg = config;
  const loading = document.getElementById('loading')!;
  const container = document.getElementById('map-container')!;

  const { rides, skipped, origin, bounds } = await loadRides(cfg, (done, total) => {
    loading.textContent = `parsing rides… ${done}/${total}`;
  });

  console.log('%cRoute Bloom', 'font-weight:bold;font-size:14px');
  console.table(
    rides.map((r) => ({
      name: r.name,
      date: r.startTime ? new Date(r.startTime).toISOString().slice(0, 10) : '—',
      miles: Number((r.fullDistanceM / METERS_PER_MILE).toFixed(1)),
      points: r.path.length,
    })),
  );
  if (skipped.length) {
    console.log(
      `skipped (< ${cfg.minRideMiles} mi):`,
      skipped.map((s) => `${s.name} (${s.miles.toFixed(1)} mi)`).join(', '),
    );
  }
  console.log('origin:', origin, 'bounds:', bounds);

  loading.textContent = 'loading basemap…';
  const scene = await createScene(container, cfg);
  loading.remove();

  // Debug handle for poking at the scene from the devtools console.
  (window as unknown as Record<string, unknown>).__routeBloom = {
    cfg,
    scene,
    rides,
    origin,
  };

  // ---- playback state ----------------------------------------------------
  const totalSeconds = cfg.durationSeconds + cfg.holdSeconds;
  let elapsed = 0; // seconds along the timeline
  let pulseSeconds = 0; // free-running clock for the origin pulse
  let playing = true;
  let speed = 1;
  let exporting = false;
  let exportCancelled = false;
  let recorder: WebmRecorder | null = null;

  const stopRecording = () => {
    recorder?.stop();
    recorder = null;
    controls.setRecording(false);
  };

  const controls = createControls({
    onTogglePlay: () => {
      if (elapsed >= totalSeconds && !playing) elapsed = 0; // replay from start
      playing = !playing;
      controls.setPlaying(playing);
    },
    onScrub: (pos) => {
      elapsed = pos * totalSeconds;
    },
    onSpeed: (mult) => (speed = mult),
    onRecordWebm: () => {
      if (recorder || exporting) return;
      elapsed = 0;
      speed = 1;
      playing = true;
      controls.setPlaying(true);
      controls.setRecording(true);
      recorder = startWebmRecording(scene.map.getCanvas(), cfg);
    },
    onExportFrames: async () => {
      if (exporting || recorder) return;
      exporting = true;
      exportCancelled = false;
      playing = false;
      controls.setPlaying(false);
      controls.setExporting(true, 'waiting for folder…');
      try {
        const written = await exportPngFrames(scene, rides, origin, cfg, {
          onProgress: (done, total) =>
            controls.setExportProgress(
              `frame ${done}/${total} @ ${cfg.export.width}×${cfg.export.height}`,
            ),
          isCancelled: () => exportCancelled,
        });
        if (written > 0 && !exportCancelled) {
          const cmd = ffmpegCommand(cfg);
          console.log('ffmpeg assembly:\n' + cmd);
          controls.showFfmpeg(cmd);
        } else {
          controls.setExporting(false);
        }
      } catch (err) {
        console.error('frame export failed:', err);
        controls.setExporting(false);
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          alert(`Frame export failed: ${err}`);
        }
      } finally {
        exporting = false;
      }
    },
    onCopyCamera: () => {
      const cam = scene.cameraAtExportZoom();
      const json = JSON.stringify(cam);
      navigator.clipboard.writeText(json);
      console.log('camera (at export zoom):', json);
    },
    onResetCamera: () => scene.resetCamera(),
    onCancelExport: () => {
      exportCancelled = true;
    },
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !exporting) {
      e.preventDefault();
      if (elapsed >= totalSeconds && !playing) elapsed = 0;
      playing = !playing;
      controls.setPlaying(playing);
    } else if (e.code === 'Escape' && recorder) {
      stopRecording();
    }
  });

  window.addEventListener('resize', () => {
    if (!exporting) scene.fitPreviewToWindow();
  });

  // ---- render loop -------------------------------------------------------
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;

    if (!exporting) {
      pulseSeconds += dt;
      if (playing) {
        elapsed = Math.min(elapsed + dt * speed, totalSeconds);
        if (elapsed >= totalSeconds) {
          if (recorder) stopRecording();
          playing = false;
          controls.setPlaying(false);
        }
      }
      const { t, timelinePos } = clockAt(cfg, elapsed);
      scene.setLayers(
        buildLayers(rides, origin, cfg, {
          t,
          pulseSeconds,
          beforeId: scene.labelLayerId,
        }),
      );
      controls.setTimeline(
        timelinePos,
        `${elapsed.toFixed(1)}s / ${totalSeconds}s · t=${t.toFixed(3)}`,
      );
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error(err);
  const loading = document.getElementById('loading');
  if (loading) loading.textContent = String(err);
});
