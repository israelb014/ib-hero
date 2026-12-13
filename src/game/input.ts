// Keyboard, gamepad and native-forwarded (Android) gamepad input -> lane presses with precise timestamps.
import { settings } from '../core/store';

export interface InputHandlers {
  down(lane: number, perf: number): void;
  up(lane: number, perf: number): void;
  star(): void;
  pause(): void;
}

// Android KeyEvent codes -> standard gamepad button index
const ANDROID_PAD: Record<number, number> = { 96: 0, 97: 1, 99: 2, 100: 3, 102: 4, 103: 5, 104: 6, 105: 7, 109: 8, 108: 9, 4: 9, 106: 10, 107: 11, 19: 12, 20: 13, 21: 14, 22: 15 };
declare global { interface Window { __ibpad?: (e: { dev: string; k?: number; down?: boolean; ax?: number[] }) => void } }

type PadListener = (btn: number, down: boolean, perf: number) => void;
const padListeners = new Set<PadListener>();
let nativePad = false;
window.__ibpad = (e) => {
  if (e.k === undefined) {
    // triggers as buttons 6/7
    if (e.ax) { padAxis(6, e.ax[4] > 0.5); padAxis(7, e.ax[5] > 0.5); }
    return;
  }
  nativePad = true;
  const b = ANDROID_PAD[e.k];
  if (b === undefined) return;
  const now = performance.now();
  padListeners.forEach((l) => l(b, !!e.down, now));
};
const axisState: Record<number, boolean> = {};
function padAxis(b: number, down: boolean) {
  if (axisState[b] === down) return;
  axisState[b] = down;
  nativePad = true;
  const now = performance.now();
  padListeners.forEach((l) => l(b, down, now));
}

/** Listen to raw gamepad buttons (used by the rebinding UI and the game). Returns unsubscribe. */
export function onPadButton(l: PadListener): () => void {
  padListeners.add(l);
  startPadPoll();
  return () => padListeners.delete(l);
}

let polling = false;
const prevPad: Record<string, boolean[]> = {};
function startPadPoll() {
  if (polling) return;
  polling = true;
  const loop = () => {
    if (!padListeners.size) { polling = false; return; }
    if (!nativePad && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      for (const p of pads) {
        if (!p) continue;
        const prev = prevPad[p.index] ?? (prevPad[p.index] = []);
        const now = performance.now();
        p.buttons.forEach((b, i) => {
          const d = b.pressed || b.value > 0.5;
          if (d !== !!prev[i]) { prev[i] = d; padListeners.forEach((l) => l(i, d, now)); }
        });
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** Attach game input. Returns detach function. */
export function attachInput(h: InputHandlers, lanes: number): () => void {
  const held = new Set<string>();
  const laneOfKey = (code: string) => {
    const i = settings.keys.indexOf(code);
    return i >= 0 && i < lanes ? i : -1;
  };
  const kd = (e: KeyboardEvent) => {
    const code = e.code || keyToCode(e.key);
    if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); h.pause(); return; }
    if (code === settings.starKey) { e.preventDefault(); if (!e.repeat) h.star(); return; }
    const l = laneOfKey(code);
    if (l < 0) return;
    e.preventDefault();
    if (e.repeat || held.has(code)) return;
    held.add(code);
    h.down(l, e.timeStamp || performance.now());
  };
  const ku = (e: KeyboardEvent) => {
    const code = e.code || keyToCode(e.key);
    const l = laneOfKey(code);
    if (l < 0) return;
    held.delete(code);
    h.up(l, e.timeStamp || performance.now());
  };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  const unpad = onPadButton((b, down, perf) => {
    if (down && b === settings.padPause) { h.pause(); return; }
    if (down && b === settings.padStar) { h.star(); return; }
    const l = settings.pad.indexOf(b);
    if (l < 0 || l >= lanes) return;
    if (down) h.down(l, perf); else h.up(l, perf);
  });
  return () => {
    window.removeEventListener('keydown', kd);
    window.removeEventListener('keyup', ku);
    unpad();
  };
}

/** Android WebView sometimes sends empty KeyboardEvent.code. */
function keyToCode(key: string): string {
  if (/^[a-z]$/i.test(key)) return 'Key' + key.toUpperCase();
  if (/^\d$/.test(key)) return 'Digit' + key;
  if (key === ' ') return 'Space';
  return key;
}

export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'רווח';
  return code.replace(/^Arrow/, '').replace('Semicolon', ';').slice(0, 6);
}

const PAD_NAMES = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'PS'];
export const padLabel = (b: number) => PAD_NAMES[b] ?? `B${b}`;
