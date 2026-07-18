import type { Config } from '../config';
import type { Ride } from '../data/types';
import { buildLayers } from '../render/layers';
import { clockAt, totalFrames } from '../render/clock';
import type { Scene } from '../render/map';

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('toBlob returned null'))),
      'image/png',
    );
  });
}

export function ffmpegCommand(cfg: Config): string {
  const { fps, framePrefix } = cfg.export;
  return [
    `# H.264 (compatible everywhere):`,
    `ffmpeg -framerate ${fps} -i ${framePrefix}%06d.png -c:v libx264 -preset slow -crf 14 -pix_fmt yuv420p -movflags +faststart route_bloom.mp4`,
    ``,
    `# ProRes 422 HQ (better for editing timelines):`,
    `ffmpeg -framerate ${fps} -i ${framePrefix}%06d.png -c:v prores_ks -profile:v 3 -pix_fmt yuv422p10le route_bloom_prores.mov`,
  ].join('\n');
}

export interface FrameExportHooks {
  onProgress: (done: number, total: number) => void;
  isCancelled: () => boolean;
}

/**
 * Deterministic frame export: advance the global clock a fixed dt per frame,
 * render at export resolution, write each frame as PNG into a directory the
 * user picks (File System Access API — Chrome).
 *
 * Returns the number of frames written (may be fewer if cancelled).
 */
export async function exportPngFrames(
  scene: Scene,
  rides: Ride[],
  origin: [number, number] | null,
  cfg: Config,
  hooks: FrameExportHooks,
): Promise<number> {
  if (typeof window.showDirectoryPicker !== 'function') {
    throw new Error('PNG export needs the File System Access API (use Chrome)');
  }
  const dir = await window.showDirectoryPicker({ mode: 'readwrite' });

  const total = totalFrames(cfg);
  const pendingWrites: Promise<void>[] = [];
  let written = 0;

  await scene.enterExportMode();
  try {
    for (let k = 0; k < total; k++) {
      if (hooks.isCancelled()) break;

      const elapsed = k / cfg.export.fps;
      const { t } = clockAt(cfg, elapsed);
      scene.setLayers(
        buildLayers(rides, origin, cfg, {
          t,
          pulseSeconds: elapsed,
          beforeId: scene.labelLayerId,
        }),
      );
      await scene.whenIdle();

      const blob = await canvasToBlob(scene.map.getCanvas());
      const name = `${cfg.export.framePrefix}${String(k).padStart(6, '0')}.png`;
      pendingWrites.push(
        dir
          .getFileHandle(name, { create: true })
          .then(async (fh) => {
            const w = await fh.createWritable();
            await w.write(blob);
            await w.close();
          }),
      );
      // Keep disk writes from piling up in memory.
      if (pendingWrites.length >= 8) {
        await Promise.all(pendingWrites.splice(0));
      }

      written = k + 1;
      hooks.onProgress(written, total);
    }
    await Promise.all(pendingWrites);
  } finally {
    scene.exitExportMode();
  }
  return written;
}
