import type { Config } from '../config';

export interface WebmRecorder {
  /** Stops recording and triggers the download. */
  stop(): void;
}

/**
 * Quick preview capture: records the live canvas in real time via
 * captureStream + MediaRecorder and downloads a .webm when stopped.
 */
export function startWebmRecording(canvas: HTMLCanvasElement, cfg: Config): WebmRecorder {
  const stream = canvas.captureStream(cfg.export.fps);
  const mimeType =
    ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) =>
      MediaRecorder.isTypeSupported(m),
    ) ?? '';
  const recorder = new MediaRecorder(stream, {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: cfg.export.webmMbps * 1_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'route_bloom_preview.webm';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  recorder.start();

  return {
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}
