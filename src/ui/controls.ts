export interface ControlsCallbacks {
  onTogglePlay(): void;
  /** pos is 0→1 across the full timeline (duration + hold). */
  onScrub(pos: number): void;
  onSpeed(mult: number): void;
  onRecordWebm(): void;
  onExportFrames(): void;
  onCopyCamera(): void;
  onResetCamera(): void;
  onCancelExport(): void;
}

export interface Controls {
  setPlaying(playing: boolean): void;
  setTimeline(pos: number, label: string): void;
  /** Hide dev controls and show the export HUD (or back). */
  setExporting(active: boolean, statusText?: string): void;
  setExportProgress(text: string): void;
  /** Show the ffmpeg command panel after a successful frame export. */
  showFfmpeg(command: string): void;
  setRecording(active: boolean): void;
}

const CSS = `
  #controls {
    position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
    display: flex; align-items: center; gap: 10px;
    background: rgba(8, 13, 18, 0.88); border: 1px solid rgba(120,160,180,0.25);
    border-radius: 10px; padding: 10px 14px; z-index: 10;
    font: 12px ui-monospace, 'SF Mono', Menlo, monospace; color: #b8c7d1;
    backdrop-filter: blur(6px);
  }
  #controls button {
    background: rgba(34, 211, 238, 0.12); color: #7fe3f5;
    border: 1px solid rgba(34, 211, 238, 0.35); border-radius: 6px;
    font: inherit; padding: 4px 10px; cursor: pointer; white-space: nowrap;
  }
  #controls button:hover { background: rgba(34, 211, 238, 0.25); }
  #controls select {
    background: #0d1620; color: #b8c7d1; border: 1px solid rgba(120,160,180,0.3);
    border-radius: 6px; font: inherit; padding: 3px 4px;
  }
  #controls input[type='range'] { width: 220px; accent-color: #22d3ee; }
  #controls .sep { width: 1px; align-self: stretch; background: rgba(120,160,180,0.25); }
  #controls #time { min-width: 132px; text-align: center; opacity: 0.85; }
  #export-hud {
    position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
    display: none; flex-direction: column; gap: 8px; max-width: min(760px, 92vw);
    background: rgba(8, 13, 18, 0.92); border: 1px solid rgba(244,114,182,0.4);
    border-radius: 10px; padding: 12px 16px; z-index: 10;
    font: 12px ui-monospace, 'SF Mono', Menlo, monospace; color: #e6d3dc;
  }
  #export-hud .row { display: flex; align-items: center; gap: 12px; }
  #export-hud button {
    background: rgba(244,114,182,0.15); color: #f9a8d0;
    border: 1px solid rgba(244,114,182,0.4); border-radius: 6px;
    font: inherit; padding: 4px 10px; cursor: pointer;
  }
  #export-hud pre {
    margin: 0; padding: 8px; background: #060a0e; border-radius: 6px;
    white-space: pre-wrap; word-break: break-all; color: #9fd8b0;
    max-height: 180px; overflow-y: auto; user-select: text;
  }
  #rec-dot {
    position: fixed; top: 14px; right: 16px; z-index: 10; display: none;
    align-items: center; gap: 7px; color: #ff6b81;
    font: 12px ui-monospace, Menlo, monospace;
  }
  #rec-dot::before {
    content: ''; width: 10px; height: 10px; border-radius: 50%;
    background: #ff3b57; animation: recblink 1.2s infinite;
  }
  @keyframes recblink { 0%,100% { opacity: 1; } 50% { opacity: 0.25; } }
`;

export function createControls(cb: ControlsCallbacks): Controls {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const panel = document.createElement('div');
  panel.id = 'controls';
  panel.innerHTML = `
    <button id="btn-play" title="space">⏸ pause</button>
    <input id="scrub" type="range" min="0" max="1000" value="0" step="1" />
    <span id="time"></span>
    <select id="speed" title="playback speed">
      <option value="0.25">0.25×</option><option value="0.5">0.5×</option>
      <option value="1" selected>1×</option><option value="2">2×</option>
      <option value="4">4×</option>
    </select>
    <div class="sep"></div>
    <button id="btn-webm" title="record a realtime preview webm">⏺ webm</button>
    <button id="btn-frames" title="deterministic 4K PNG frame export">🎞 frames</button>
    <div class="sep"></div>
    <button id="btn-copycam" title="copy current camera as config JSON">📋 camera</button>
    <button id="btn-resetcam" title="reset camera to config">🎯 reset</button>
  `;
  document.body.append(panel);

  const hud = document.createElement('div');
  hud.id = 'export-hud';
  hud.innerHTML = `
    <div class="row">
      <span id="export-status">exporting…</span>
      <button id="btn-cancel">cancel</button>
      <button id="btn-close" style="display:none">close</button>
      <button id="btn-copy-ffmpeg" style="display:none">copy ffmpeg cmd</button>
    </div>
    <pre id="ffmpeg-cmd" style="display:none"></pre>
  `;
  document.body.append(hud);

  const recDot = document.createElement('div');
  recDot.id = 'rec-dot';
  recDot.textContent = 'REC — esc to stop';
  document.body.append(recDot);

  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const btnPlay = $<HTMLButtonElement>('btn-play');
  const scrub = $<HTMLInputElement>('scrub');
  const time = $<HTMLSpanElement>('time');
  const status = $<HTMLSpanElement>('export-status');
  const ffmpegPre = $<HTMLPreElement>('ffmpeg-cmd');
  const btnCancel = $<HTMLButtonElement>('btn-cancel');
  const btnClose = $<HTMLButtonElement>('btn-close');
  const btnCopyFfmpeg = $<HTMLButtonElement>('btn-copy-ffmpeg');

  let scrubbing = false;

  btnPlay.onclick = () => cb.onTogglePlay();
  scrub.addEventListener('pointerdown', () => (scrubbing = true));
  scrub.addEventListener('pointerup', () => (scrubbing = false));
  scrub.addEventListener('input', () => cb.onScrub(Number(scrub.value) / 1000));
  $<HTMLSelectElement>('speed').onchange = (e) =>
    cb.onSpeed(Number((e.target as HTMLSelectElement).value));
  $<HTMLButtonElement>('btn-webm').onclick = () => cb.onRecordWebm();
  $<HTMLButtonElement>('btn-frames').onclick = () => cb.onExportFrames();
  $<HTMLButtonElement>('btn-copycam').onclick = () => cb.onCopyCamera();
  $<HTMLButtonElement>('btn-resetcam').onclick = () => cb.onResetCamera();
  btnCancel.onclick = () => cb.onCancelExport();
  btnClose.onclick = () => {
    hud.style.display = 'none';
    panel.style.display = 'flex';
  };
  btnCopyFfmpeg.onclick = () => navigator.clipboard.writeText(ffmpegPre.textContent ?? '');

  return {
    setPlaying(playing) {
      btnPlay.textContent = playing ? '⏸ pause' : '▶ play';
    },
    setTimeline(pos, label) {
      if (!scrubbing) scrub.value = String(Math.round(pos * 1000));
      time.textContent = label;
    },
    setExporting(active, statusText) {
      panel.style.display = active ? 'none' : 'flex';
      hud.style.display = active ? 'flex' : 'none';
      if (active) {
        status.textContent = statusText ?? 'exporting…';
        btnCancel.style.display = '';
        btnClose.style.display = 'none';
        btnCopyFfmpeg.style.display = 'none';
        ffmpegPre.style.display = 'none';
      }
    },
    setExportProgress(text) {
      status.textContent = text;
    },
    showFfmpeg(command) {
      hud.style.display = 'flex';
      panel.style.display = 'none';
      status.textContent = 'frames exported — assemble with:';
      btnCancel.style.display = 'none';
      btnClose.style.display = '';
      btnCopyFfmpeg.style.display = '';
      ffmpegPre.style.display = '';
      ffmpegPre.textContent = command;
    },
    setRecording(active) {
      recDot.style.display = active ? 'flex' : 'none';
      panel.style.display = active ? 'none' : 'flex';
    },
  };
}
